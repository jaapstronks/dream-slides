import fs from 'node:fs/promises';
import path from 'node:path';
import { renderSlideHtml } from './render-slide.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import {
  buildEmbeddedFontCss,
  stripFontFacesFromCss,
} from './embed-fonts.js';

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

export async function buildPrintHtml(repoRoot, pres) {
  const baseCss = await readTextIfExists(
    path.join(repoRoot, 'css', 'ciiic-base.css')
  );
  const appCss = await readTextIfExists(
    path.join(repoRoot, 'client', 'styles', 'base.css')
  );
  const themeCss = await readTextIfExists(
    path.join(repoRoot, 'client', 'styles', 'theme.css')
  );
  const slidesCss = await readTextIfExists(
    path.join(repoRoot, 'client', 'styles', 'slides.css')
  );
  const fontCss = await buildEmbeddedFontCss(repoRoot);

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

  const title = escapeHtml(pres.title || 'Presentation');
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
    .map(
      (s) =>
        `<div class="print-page">${renderSlideHtml(
          s
        )}</div>`
    )
    .join('\n');
  slidesHtml = await embedImgSrcDataUrls(
    repoRoot,
    slidesHtml
  );

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title} (Print)</title>
    <style>
${fontCss}
${stripFontFacesFromCss(baseCss)}
${stripFontFacesFromCss(appCss)}
${themeCss}
${slidesCss}

      /* Print layout: one slide per page */
      body { padding: 0; }
      .print-wrap { background: #fff; color: #000; }
      .print-toolbar {
        position: sticky;
        top: 0;
        padding: 12px 16px;
        background: rgba(0,0,0,0.75);
        color: #fff;
        display: flex;
        gap: 12px;
        align-items: center;
        z-index: 10;
      }
      .print-toolbar .btn { border-radius: 6px; }
      .print-page {
        width: 100vw;
        height: 100vh;
        page-break-after: always;
        break-after: page;
        display: flex;
      }
      .print-page .slide { width: 100%; height: 100%; }
      @media print {
        .print-toolbar { display: none !important; }
        .print-page { width: 100%; height: 100%; }
        @page { margin: 0; }
      }
    </style>
  </head>
  <body class="print-wrap">
    <div class="print-toolbar">
      <div style="flex:1">${title}</div>
      <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
    </div>
    ${slidesHtml}
  </body>
</html>`;
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
