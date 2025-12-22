import fs from 'node:fs/promises';
import path from 'node:path';
import { renderSlideHtml } from './render-slide.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import {
  buildEmbeddedFontCss,
  stripFontFacesFromCss,
} from './embed-fonts.js';
import { readCssWithImports } from './read-css-with-imports.js';
import { themeVarsCssText } from './themes.js';

async function readTextIfExists(p) {
  try {
    return await fs.readFile(p, 'utf8');
  } catch {
    return '';
  }
}

async function toDataUrlIfLocal(repoRoot, urlOrPath) {
  const s = String(urlOrPath || '');
  if (
    !s.startsWith('/uploads/') &&
    !s.startsWith('/assets/') &&
    !s.startsWith('/client/')
  )
    return s;

  const abs = s.startsWith('/uploads/')
    ? path.join(
        repoRoot,
        'server',
        'uploads',
        s.replace('/uploads/', '')
      )
    : path.join(repoRoot, s.replace(/^\//, ''));

  try {
    const buf = await fs.readFile(abs);
    const ext = path.extname(abs).slice(1).toLowerCase();
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'gif'
        ? 'image/gif'
        : ext === 'webp'
        ? 'image/webp'
        : ext === 'svg'
        ? 'image/svg+xml'
        : ext === 'avif'
        ? 'image/avif'
        : 'application/octet-stream';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return s;
  }
}

async function embedImgSrcDataUrls(repoRoot, html) {
  const s = String(html || '');
  const matches = [
    ...s.matchAll(
      /\ssrc="(\/(?:uploads|assets|client)\/[^"]+)"/g
    ),
  ];
  if (!matches.length) return s;

  const uniq = new Map();
  for (const m of matches) uniq.set(m[1], true);

  let out = s;
  for (const src of uniq.keys()) {
    const data = await toDataUrlIfLocal(repoRoot, src);
    if (data !== src) {
      out = out.split(`src="${src}"`).join(`src="${data}"`);
    }
  }
  return out;
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isProbablyUrl(s) {
  const t = String(s || '').trim();
  return /^https?:\/\//i.test(t) || t.startsWith('//');
}

function renderVideoSlidePngHtml(slide) {
  const content =
    slide && typeof slide === 'object' ? slide.content : {};
  const title = String(content?.title || '').trim();
  const bg =
    content?.background === 'lime'
      ? 'slide-bg-lime'
      : 'slide-bg-mist';
  const source = String(content?.source || '').trim();

  const titleHtml = title
    ? `<div class="heading">${escapeHtml(title)}</div>`
    : '';

  const bodyHtml = source
    ? isProbablyUrl(source)
      ? `<div style="word-break:break-all;">${escapeHtml(
          source
        )}</div>`
      : `<div style="word-break:break-all;">${escapeHtml(
          source
        )}</div>`
    : `<div>Video bron ontbreekt</div>`;

  return `
    <div class="slide slide-video ${bg}">
      <div class="slide-inner">
        ${titleHtml}
        <div class="video-frame">
          <div class="video-empty">
            <div style="font-weight:600; margin-bottom:6px;">Video</div>
            ${bodyHtml}
            <div style="margin-top:8px; opacity:0.75;">
              (Video’s kunnen niet in PNG worden ingesloten.)
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function buildSlidePngHtml(repoRoot, slide, { theme = null } = {}) {
  const appCss = await readCssWithImports(
    repoRoot,
    path.join(repoRoot, 'client', 'styles', 'app.css')
  );
  const themeCss = await readTextIfExists(
    path.join(repoRoot, 'client', 'styles', 'theme.css')
  );
  const slidesCss = await readCssWithImports(
    repoRoot,
    path.join(repoRoot, 'client', 'styles', 'slides.css')
  );
  const fontCss = await buildEmbeddedFontCss(repoRoot, theme);
  const themeVarsCss = themeVarsCssText(theme);

  const imageFieldKeysForType = (type) => {
    const def = SLIDE_TYPES?.[type];
    if (!def?.fields) return [];
    return def.fields
      .filter(
        (f) =>
          f?.type === 'image' && typeof f?.key === 'string'
      )
      .map((f) => f.key);
  };

  const cloned = structuredClone(slide);
  const imgKeys = imageFieldKeysForType(cloned?.type);
  for (const k of imgKeys) {
    if (cloned?.content?.[k]) {
      cloned.content[k] = await toDataUrlIfLocal(
        repoRoot,
        cloned.content[k]
      );
    }
  }

  let slideHtml =
    cloned?.type === 'video-slide'
      ? renderVideoSlidePngHtml(cloned)
      : renderSlideHtml(cloned, { theme });
  slideHtml = await embedImgSrcDataUrls(repoRoot, slideHtml);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
${fontCss}
${stripFontFacesFromCss(appCss)}
${themeVarsCss}
${themeCss}
${stripFontFacesFromCss(slidesCss)}
      /* Rendered PNGs are static; keep gradients deterministic and avoid animation timing. */
      .ps-theme { --t-gradient-enabled: 0; }
      html, body { margin: 0; padding: 0; }
      body { width: 1600px; height: 900px; overflow: hidden; }
      .slide { width: 1600px !important; height: 900px !important; }
    </style>
  </head>
  <body>
    <div class="ps-theme">${slideHtml}</div>
  </body>
</html>`;
}

let browserPromise = null;

async function firstExistingPath(paths) {
  for (const p of paths) {
    const t = String(p || '').trim();
    if (!t) continue;
    try {
      await fs.access(t);
      return t;
    } catch {
      // continue
    }
  }
  return '';
}

async function getBrowser() {
  if (browserPromise) return browserPromise;
  browserPromise = (async () => {
    let puppeteer;
    try {
      puppeteer = await import('puppeteer-core');
    } catch (e) {
      const err = new Error(
        'PNG export requires puppeteer-core. Install it with: npm i puppeteer-core'
      );
      err.code = 'PUPPETEER_MISSING';
      throw err;
    }

    const envPath = String(
      process.env.PUPPETEER_EXECUTABLE_PATH ||
        process.env.CHROME_BIN ||
        ''
    ).trim();

    const candidates = [
      envPath,
      // Linux (Debian/Ubuntu/Alpine)
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      // macOS
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      // Windows (common installs)
      'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe',
      'C:\\\\Program Files (x86)\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe',
    ];

    const executablePath = await firstExistingPath(candidates);
    if (!executablePath) {
      const err = new Error(
        'PNG export needs a Chrome/Chromium executable. Install Chrome (locally) or Chromium (in Docker), or set PUPPETEER_EXECUTABLE_PATH to the browser binary.'
      );
      err.code = 'CHROME_MISSING';
      throw err;
    }

    return puppeteer.launch({
      headless: true,
      executablePath,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ],
    });
  })();
  return browserPromise;
}

export async function renderSlideToPngBuffer(
  repoRoot,
  slide,
  { scale = 2, theme = null } = {}
) {
  const s = Math.max(1, Math.min(3, Number(scale) || 2));
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({
      width: 1600,
      height: 900,
      deviceScaleFactor: s,
    });
    const html = await buildSlidePngHtml(repoRoot, slide, { theme });
    await page.setContent(html, { waitUntil: 'load' });
    try {
      await page.evaluate(() => document.fonts?.ready);
    } catch {
      // ignore
    }
    const buf = await page.screenshot({
      type: 'png',
      fullPage: false,
    });
    return buf;
  } finally {
    try {
      await page.close();
    } catch {
      // ignore
    }
  }
}


