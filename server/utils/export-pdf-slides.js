import path from 'node:path';
import { renderSlideHtml } from './render-slide.js';
import {
  buildEmbeddedFontCss,
  stripFontFacesFromCss,
} from './embed-fonts.js';
import { readCssWithImports } from './read-css-with-imports.js';
import { stripLiveOnlySlidesFromPresentation } from './public-output.js';
import { themeVarsCssText } from './themes.js';
import { resolveDocLangFromPresentation } from './doc-lang.js';
import { sandboxWatermarkCss, sandboxWatermarkEnabled, sandboxWatermarkHtml } from './sandbox-watermark.js';
import {
  escapeHtml,
  readTextIfExists,
  toDataUrlIfLocal,
  embedImgSrcDataUrls,
  imageFieldKeysForType,
  isProbablyUrl,
} from './html-utils.js';

function renderVideoSlidePdfHtml(slide) {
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

  const linkHtml = source
    ? `<div class="video-empty">
        <div style="font-weight:600; margin-bottom:6px;">Video</div>
        ${
          isProbablyUrl(source)
            ? `<div style="word-break:break-all;">
                <a href="${escapeHtml(
                  source
                )}" target="_blank" rel="noopener noreferrer">${escapeHtml(
                source
              )}</a>
              </div>`
            : `<div style="word-break:break-all;">${escapeHtml(
                source
              )}</div>`
        }
        <div style="margin-top:8px; opacity:0.75;">
          (Video’s can’t worden ingesloten in een PDF. Gebruik de link hierboven.)
        </div>
      </div>`
    : `<div class="video-empty">Video bron ontbreekt</div>`;

  return `
    <div class="slide slide-video ${bg}">
      <div class="slide-inner">
        ${titleHtml}
        <div class="video-frame">
          ${linkHtml}
        </div>
      </div>
    </div>
  `;
}

export async function buildSlidesPdfHtml(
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

  const title = escapeHtml(pres.title || 'Presentation');

  // Embed uploads referenced as field values
  const slides = [];
  for (const slide of pres.slides || []) {
    const cloned = structuredClone(slide);
    const imgKeys = imageFieldKeysForType(cloned?.type);
    for (const k of imgKeys) {
      if (cloned?.content?.[k]) {
        cloned.content[k] = await toDataUrlIfLocal(
          repoRoot,
          cloned.content[k],
          { includeClient: true }
        );
      }
    }
    slides.push(cloned);
  }

  let pagesHtml = slides
    .map((s) => {
      const slideHtml =
        s?.type === 'video-slide'
          ? renderVideoSlidePdfHtml(s)
          : renderSlideHtml(s, { theme });
      return `<div class="pdf-page"><div class="pdf-stage ps-theme">${wmHtml}${slideHtml}</div></div>`;
    })
    .join('\n');
  pagesHtml = await embedImgSrcDataUrls(repoRoot, pagesHtml, { includeClient: true });

  // A4 landscape in CSS pixels varies by browser DPI; we use JS to scale the 1600x900 slide canvas per page.
  return `<!doctype html>
<html lang="${escapeHtml(docLang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title} (PDF Slides)</title>
    <style>
${fontCss}
${stripFontFacesFromCss(appCss)}
${themeVarsCss}
${themeCss}
${stripFontFacesFromCss(slidesCss)}
${wmCss}

      /* Export/print is a static medium; disable animated gradients to avoid flaky print engines. */
      .ps-theme { --t-gradient-enabled: 0; }

      /* Make browsers preserve colors as much as possible in print/PDF */
      html, body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        margin: 0;
        padding: 0;
        background: #1b1f1e;
      }

      .pdf-toolbar {
        position: sticky;
        top: 0;
        z-index: 10;
        padding: 12px 16px;
        background: rgba(0,0,0,0.72);
        color: #fff;
        display: flex;
        gap: 12px;
        align-items: center;
      }
      .pdf-toolbar .btn { border-radius: 6px; }

      /* One slide per A4 landscape page */
      .pdf-page {
        position: relative;
        width: 297mm;
        height: 210mm;
        margin: 14mm auto;
        background: #fff;
        overflow: hidden;
        box-shadow: 0 14px 40px rgba(0,0,0,0.35);
      }

      .pdf-stage {
        position: absolute;
        top: 0;
        left: 0;
        width: 1600px;
        height: 900px;
        transform-origin: top left;
        /* transform is set by JS per page: translate(x,y) scale(s) */
      }
      .pdf-stage .slide {
        width: 1600px;
        height: 900px;
        max-width: none;
        max-height: none;
      }

      @media print {
        body { background: #fff; }
        .pdf-toolbar { display: none !important; }
        .pdf-page {
          margin: 0;
          box-shadow: none;
        }
        @page {
          /* Safari is more reliable with explicit dimensions than “A4 landscape”. */
          size: 297mm 210mm;
          margin: 0;
        }
      }
    </style>
  </head>
  <body>
    <div class="pdf-toolbar">
      <div style="flex:1">${title}</div>
      <button class="btn btn-primary" onclick="window.print()">Save as PDF</button>
      <div style="opacity:0.85; font-size:12px;">Tip: if colors look muted, enable “Background graphics” in the print dialog.</div>
    </div>
    ${pagesHtml}
    <script>
      (function() {
        const SLIDE_W = 1600;
        const SLIDE_H = 900;
        function layout() {
          const pages = document.querySelectorAll('.pdf-page');
          for (const page of pages) {
            const stage = page.querySelector('.pdf-stage');
            if (!stage) continue;
            const r = page.getBoundingClientRect();
            const scale = Math.min(r.width / SLIDE_W, r.height / SLIDE_H);
            const x = (r.width - SLIDE_W * scale) / 2;
            const y = (r.height - SLIDE_H * scale) / 2;
            stage.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
          }
        }
        window.addEventListener('resize', layout);
        window.addEventListener('beforeprint', layout);
        // Wait a tick for fonts/styles to apply before first layout.
        setTimeout(layout, 50);
        setTimeout(layout, 250);
      })();
    </script>
  </body>
</html>`;
}


