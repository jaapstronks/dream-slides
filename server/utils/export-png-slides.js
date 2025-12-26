import fs from 'node:fs/promises';
import path from 'node:path';
import { renderSlideHtml } from './render-slide.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import {
  buildEmbeddedFontCss,
  stripFontFacesFromCss,
} from './embed-fonts.js';
import { readCssWithImports } from './read-css-with-imports.js';
import { stripLiveOnlySlidesFromPresentation } from './public-output.js';
import { themeVarsCssText } from './themes.js';
import { resolveDocLangFromPresentation } from './doc-lang.js';
import { sandboxWatermarkCss, sandboxWatermarkEnabled, sandboxWatermarkHtml } from './sandbox-watermark.js';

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

export async function buildSlidesPngExportHtml(
  repoRoot,
  pres,
  { theme = null, watermark = null } = {}
) {
  pres = stripLiveOnlySlidesFromPresentation(pres);
  const docLang = resolveDocLangFromPresentation(pres);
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
  const wmOn = sandboxWatermarkEnabled(watermark);
  const wmCss = wmOn ? sandboxWatermarkCss() : '';
  const wmHtml = wmOn ? sandboxWatermarkHtml() : '';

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

  const titleRaw = pres.title || 'Presentation';
  const title = escapeHtml(titleRaw);

  // Embed uploads referenced as field values
  const slides = [];
  for (const slide of pres.slides || []) {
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
    slides.push(cloned);
  }

  let slidesHtml = slides
    .map((s, idx) => {
      const slideHtml =
        s?.type === 'video-slide'
          ? renderVideoSlidePngHtml(s)
          : renderSlideHtml(s, { theme });
      return `<div class="png-item" data-idx="${idx}">
        <div class="png-thumb ps-theme">${wmHtml}${slideHtml}</div>
        <div class="png-actions">
          <button class="btn btn-secondary png-one">Download slide ${idx + 1}</button>
          <span class="png-status" aria-live="polite"></span>
        </div>
      </div>`;
    })
    .join('\n');

  // Embed any remaining <img src="/uploads|/assets|/client/..."> into data URLs.
  slidesHtml = await embedImgSrcDataUrls(repoRoot, slidesHtml);

  return `<!doctype html>
<html lang="${escapeHtml(docLang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title} (PNG Export)</title>
    <style id="pngExportCss">
${fontCss}
${stripFontFacesFromCss(appCss)}
${themeVarsCss}
${themeCss}
${stripFontFacesFromCss(slidesCss)}
${wmCss}
      /* PNG export is static; disable animated gradients so the result is deterministic. */
      .ps-theme { --t-gradient-enabled: 0; }
    </style>
    <style>
      body { margin: 0; background: #0f1413; color: #fff; }
      .toolbar {
        position: sticky;
        top: 0;
        z-index: 10;
        padding: 12px 16px;
        background: rgba(0,0,0,0.72);
        display: flex;
        gap: 10px;
        align-items: center;
      }
      .toolbar .btn { border-radius: 6px; }
      .wrap { max-width: 980px; margin: 0 auto; padding: 16px; }
      .hint { opacity: 0.82; font-size: 13px; }
      .list { display: grid; gap: 14px; margin-top: 14px; }
      .png-item {
        border: 1px solid rgba(255,255,255,0.14);
        border-radius: 12px;
        padding: 12px;
        background: rgba(255,255,255,0.04);
      }
      .png-actions { display: flex; gap: 10px; align-items: center; margin-top: 10px; }
      .png-status { opacity: 0.8; font-size: 12px; }

      .png-thumb {
        border-radius: 10px;
        overflow: hidden;
        border: 1px solid rgba(255,255,255,0.12);
        background: rgba(0,0,0,0.25);
        aspect-ratio: 16 / 9;
        position: relative;
        --thumb-scale: 0.18;
      }
      .png-thumb .slide {
        position: absolute;
        top: 0;
        left: 0;
        width: 1600px;
        height: 900px;
        transform: scale(var(--thumb-scale));
        transform-origin: top left;
        max-width: none;
        max-height: none;
      }
    </style>
  </head>
  <body>
    <div class="toolbar">
      <div style="flex:1">${title}</div>
      <button class="btn btn-primary" id="btnAll">Download all PNGs</button>
      <label class="hint" style="display:flex; gap:8px; align-items:center;">
        <span>Scale</span>
        <select id="scaleSel" class="form-input" style="width:auto;">
          <option value="1">1x (1600×900)</option>
          <option value="2" selected>2x (3200×1800)</option>
        </select>
      </label>
    </div>
    <div class="wrap">
      <div class="hint">
        Exporteert elke slide als PNG. Als je browser meerdere downloads blokkeert, gebruik per-slide download.
      </div>
      <div class="list" id="list">
        ${slidesHtml}
      </div>
    </div>
    <script>
      (function() {
        const SLIDE_W = 1600;
        const SLIDE_H = 900;

        function slideUrl(idx1) {
          const scale = Number(document.getElementById('scaleSel')?.value || 2) || 2;
          // Preserve current query params (notably lang=...) when requesting individual PNG files.
          let u;
          try { u = new URL(location.href); } catch { u = null; }
          const basePath = location.pathname + '/' + String(idx1) + '.png';
          if (!u) return basePath + '?scale=' + encodeURIComponent(String(scale));
          u.pathname = basePath;
          u.searchParams.set('scale', String(scale));
          return u.pathname + '?' + u.searchParams.toString();
        }

        function layoutThumbs() {
          const thumbs = document.querySelectorAll('.png-thumb');
          for (const el of thumbs) {
            const r = el.getBoundingClientRect();
            const scale = Math.min(r.width / SLIDE_W, r.height / SLIDE_H);
            el.style.setProperty('--thumb-scale', String(scale));
          }
        }

        async function downloadOne(itemEl, idx) {
          const status = itemEl.querySelector('.png-status');
          const url = slideUrl(idx + 1);
          status.textContent = 'Downloading…';
          // Trigger download (server sets Content-Disposition: attachment)
          const a = document.createElement('a');
          a.href = url;
          a.rel = 'noopener noreferrer';
          a.target = '_blank';
          document.body.appendChild(a);
          a.click();
          a.remove();
          status.textContent = 'Started download.';
          setTimeout(() => { status.textContent = ''; }, 1500);
        }

        const items = Array.from(document.querySelectorAll('.png-item'));
        items.forEach((itemEl) => {
          const idx = Number(itemEl.dataset.idx || 0) || 0;
          const btn = itemEl.querySelector('.png-one');
          btn?.addEventListener('click', async () => {
            try { await downloadOne(itemEl, idx); }
            catch (e) {
              const status = itemEl.querySelector('.png-status');
              if (status) status.textContent = String(e?.message || e);
            }
          });
        });

        let busy = false;
        document.getElementById('btnAll')?.addEventListener('click', async () => {
          if (busy) return;
          busy = true;
          try {
            for (let i = 0; i < items.length; i += 1) {
              await downloadOne(items[i], i);
              // Give the browser some breathing room between downloads.
              await new Promise((r) => setTimeout(r, 250));
            }
          } catch (e) {
            alert(String(e?.message || e));
          } finally {
            busy = false;
          }
        });

        window.addEventListener('resize', layoutThumbs);
        setTimeout(layoutThumbs, 50);
        setTimeout(layoutThumbs, 250);
      })();
    </script>
  </body>
</html>`;
}


