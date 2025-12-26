import fs from 'node:fs/promises';
import path from 'node:path';
import { renderSlideHtml } from './render-slide.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import {
  buildEmbeddedFontCss,
  stripFontFacesFromCss,
} from './embed-fonts.js';
import { stripLiveOnlySlidesFromPresentation } from './public-output.js';
import { readCssWithImports } from './read-css-with-imports.js';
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
    !s.startsWith('/assets/')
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
    ...s.matchAll(/\ssrc="(\/(?:uploads|assets)\/[^"]+)"/g),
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

export async function buildStandaloneHtml(
  repoRoot,
  pres,
  { headHtml = '', topbarRightHtml = '', theme = null, watermark = null } = {}
) {
  pres = stripLiveOnlySlidesFromPresentation(pres);
  const docLang = resolveDocLangFromPresentation(pres);
  const appCss = await readCssWithImports(
    repoRoot,
    path.join(repoRoot, 'client', 'styles', 'app.css')
  );
  const themeCss = await readCssWithImports(
    repoRoot,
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

  // Embed uploads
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
      (s) => {
        const c =
          s?.content && typeof s.content === 'object' ? s.content : {};
        const a11yTitle = typeof c?.a11yTitle === 'string' ? c.a11yTitle.trim() : '';
        const a11ySummary =
          typeof c?.a11ySummary === 'string' ? c.a11ySummary.trim() : '';
        const a11yTitleAttr = a11yTitle
          ? ` data-a11y-title="${escapeHtml(a11yTitle)}"`
          : '';
        const a11ySummaryAttr = a11ySummary
          ? ` data-a11y-summary="${escapeHtml(a11ySummary)}"`
          : '';
        return `<section class="deck-slide" data-slide-id="${escapeHtml(
          s.id
        )}"${a11yTitleAttr}${a11ySummaryAttr}>${renderSlideHtml(s, { theme })}</section>`;
      }
    )
    .join('\n');
  slidesHtml = await embedImgSrcDataUrls(
    repoRoot,
    slidesHtml
  );
  const title = escapeHtml(pres.title || 'Presentation');
  const extraHead = String(headHtml || '');
  const extraTopbar = String(topbarRightHtml || '');

  return `<!doctype html>
<html lang="${escapeHtml(docLang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    ${extraHead}
    <script src="https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js" data-bunny-playerjs="1"></script>
    <style>
${fontCss}
${stripFontFacesFromCss(appCss)}
${themeVarsCss}
${themeCss}
${slidesCss}
${wmCss}

      /* Standalone published view: scale fixed design (1600×900) to fit viewport, letterboxed. */
      .export-body .deck {
        align-items: stretch;
        justify-content: stretch;
      }
      .ps-standalone-stage-wrap {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #000;
      }
      .ps-standalone-stage {
        position: absolute;
        width: 1600px;
        height: 900px;
        left: 0;
        top: 0;
        transform-origin: top left;
        max-width: none;
        max-height: none;
      }

      /* Standalone published view: visible navigation controls (touch + discoverability). */
      .ps-standalone-progress-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 6px;
      }
      .ps-standalone-nav {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      /* Override presenter default spacing when we put the progress text in a row. */
      .presenter-progress .presenter-progress-text {
        margin-bottom: 0;
        white-space: nowrap;
      }
    </style>
  </head>
  <body class="export-body">
    <a class="skip-link" href="#deck">Skip to slides</a>
    <div class="presenter-shell">
      <div class="presenter-topbar">
        <div class="presenter-title">${title}</div>
        <div class="row" style="gap: 10px; align-items:center;">
          ${extraTopbar}
          <div class="presenter-help">←/→ or Space · F fullscreen · Esc</div>
        </div>
      </div>
      <div id="deck" class="deck" aria-live="polite">
        <div id="stageWrap" class="ps-standalone-stage-wrap">
          <div id="stage" class="ps-standalone-stage ps-theme">
            ${wmHtml}
            ${slidesHtml}
          </div>
        </div>
      </div>
      <div class="presenter-progress">
        <div id="srStatus" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></div>
        <div class="ps-standalone-progress-row">
          <div class="ps-standalone-nav" aria-label="Slide navigation">
            <button id="btnPrev" class="btn btn-secondary is-compact" type="button" aria-label="Previous slide">Previous</button>
            <button id="btnNext" class="btn btn-secondary is-compact" type="button" aria-label="Next slide">Next</button>
          </div>
          <div id="progressText" class="presenter-progress-text" aria-live="polite"></div>
        </div>
        <div class="presenter-progress-bar"><div id="progressFill" class="presenter-progress-fill"></div></div>
      </div>
    </div>
    <script>
      (function() {
        const BASE_W = 1600;
        const BASE_H = 900;

        // Bunny Stream Player.js support (for video-slide embeds)
        let bunnyPlayerJsPromise = null;
        function ensureBunnyPlayerJs() {
          if (window.playerjs && window.playerjs.Player) return Promise.resolve();
          if (bunnyPlayerJsPromise) return bunnyPlayerJsPromise;
          bunnyPlayerJsPromise = new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-bunny-playerjs="1"]');
            if (existing) {
              existing.addEventListener('load', () => resolve(), { once: true });
              existing.addEventListener('error', () => reject(new Error('Failed to load Player.js')), { once: true });
              return;
            }
            const s = document.createElement('script');
            s.src = 'https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js';
            s.async = true;
            s.dataset.bunnyPlayerjs = '1';
            s.addEventListener('load', () => resolve(), { once: true });
            s.addEventListener('error', () => reject(new Error('Failed to load Player.js')), { once: true });
            document.head.appendChild(s);
          });
          return bunnyPlayerJsPromise;
        }
        function initVideoEmbeds(rootEl) {
          if (!rootEl) return;
          const iframes = rootEl.querySelectorAll('.slide-video iframe[data-bunny-playerjs="1"]');
          if (!iframes.length) return;
          ensureBunnyPlayerJs().then(() => {
            for (const iframe of iframes) {
              if (iframe.dataset.playerjsReady === '1') continue;
              iframe.dataset.playerjsReady = '1';
              try { new window.playerjs.Player(iframe); } catch (e) {}
            }
          }).catch(() => {});
        }

        function pauseVideoEmbeds(rootEl) {
          if (!rootEl) return;
          const iframes = rootEl.querySelectorAll('.slide-video iframe');
          for (const iframe of iframes) {
            const noAuto = iframe && iframe.dataset ? iframe.dataset.videoSrcNoautoplay : '';
            if (noAuto && iframe.getAttribute('src') !== noAuto) {
              iframe.setAttribute('src', noAuto);
            }
          }
        }

        function activateVideoEmbeds(rootEl) {
          if (!rootEl) return;
          initVideoEmbeds(rootEl);
          const iframes = rootEl.querySelectorAll('.slide-video iframe');
          for (const iframe of iframes) {
            const wantsAuto = iframe && iframe.dataset ? iframe.dataset.videoAutoplay === '1' : false;
            const src = (wantsAuto && iframe.dataset.videoSrcAutoplay) || iframe.dataset.videoSrcNoautoplay || iframe.getAttribute('src') || '';
            if (src && iframe.getAttribute('src') !== src) iframe.setAttribute('src', src);
          }
        }

        const stageWrapEl = document.getElementById('stageWrap');
        const stageEl = document.getElementById('stage');
        const btnPrev = document.getElementById('btnPrev');
        const btnNext = document.getElementById('btnNext');
        const srStatus = document.getElementById('srStatus');

        // Scale the fixed 1600×900 stage to fit the available area (between topbar and progress).
        function updateStageScale() {
          if (!stageWrapEl || !stageEl) return;
          const w = stageWrapEl.clientWidth || 1;
          const h = stageWrapEl.clientHeight || 1;
          const scale = Math.max(0.05, Math.min(w / BASE_W, h / BASE_H));
          const sw = BASE_W * scale;
          const sh = BASE_H * scale;
          const left = Math.max(0, (w - sw) / 2);
          const top = Math.max(0, (h - sh) / 2);
          stageEl.style.left = left + 'px';
          stageEl.style.top = top + 'px';
          stageEl.style.transform = 'scale(' + scale + ')';
        }
        updateStageScale();
        try {
          const ro = new ResizeObserver(() => updateStageScale());
          if (stageWrapEl) ro.observe(stageWrapEl);
        } catch {
          window.addEventListener('resize', updateStageScale, { passive: true });
        }

        const slides = Array.from(document.querySelectorAll('.deck-slide'));
        let idx = 0;
        function clamp(n) { return Math.max(0, Math.min(slides.length - 1, n)); }
        function updateNavDisabled() {
          if (btnPrev) btnPrev.disabled = idx <= 0;
          if (btnNext) btnNext.disabled = idx >= slides.length - 1;
        }
        function readHeadingFromSlideEl(deckSlideEl) {
          const root = deckSlideEl ? deckSlideEl.querySelector('.slide') : null;
          if (!root) return '';
          const h = root.querySelector('h1, h2, h3');
          const t = h ? String(h.textContent || '').trim() : '';
          return t;
        }
        function slideA11yLabel(deckSlideEl) {
          const n = idx + 1;
          const total = slides.length;
          const prefix = total ? ('Slide ' + n + ' of ' + total) : ('Slide ' + n);
          const t1 = deckSlideEl && deckSlideEl.dataset ? String(deckSlideEl.dataset.a11yTitle || '').trim() : '';
          const t2 = t1 || readHeadingFromSlideEl(deckSlideEl);
          return t2 ? (prefix + ': ' + t2) : prefix;
        }
        function slideA11ySummary(deckSlideEl) {
          return deckSlideEl && deckSlideEl.dataset
            ? String(deckSlideEl.dataset.a11ySummary || '').trim()
            : '';
        }
        function updateSlideA11y() {
          for (let j = 0; j < slides.length; j += 1) {
            const s = slides[j];
            const isActive = j === idx;
            s.classList.toggle('is-active', isActive);
            s.setAttribute('aria-hidden', isActive ? 'false' : 'true');
            if (isActive) {
              s.setAttribute('aria-current', 'true');
              s.removeAttribute('inert');
            } else {
              s.removeAttribute('aria-current');
              s.setAttribute('inert', '');
            }
          }
        }
        function show(i) {
          const prev = slides[idx];
          idx = clamp(i);
          updateSlideA11y();
          if (prev && prev !== slides[idx]) pauseVideoEmbeds(prev);
          activateVideoEmbeds(slides[idx]);
          const txt = document.getElementById('progressText');
          const fill = document.getElementById('progressFill');
          if (txt) txt.textContent = (idx + 1) + ' / ' + slides.length;
          if (fill) fill.style.width = (slides.length ? ((idx + 1) / slides.length * 100) : 0) + '%';
          updateNavDisabled();
          if (srStatus) {
            const label = slideA11yLabel(slides[idx]);
            const summary = slideA11ySummary(slides[idx]);
            srStatus.textContent = summary ? (label + '. ' + summary) : label;
          }
          history.replaceState(null, '', '#slide=' + idx);
        }
        function next() { show(idx + 1); }
        function prev() { show(idx - 1); }
        function toggleFullscreen() {
          const d = document.documentElement;
          if (!document.fullscreenElement) d.requestFullscreen && d.requestFullscreen();
          else document.exitFullscreen && document.exitFullscreen();
        }
        if (btnPrev) btnPrev.addEventListener('click', () => prev());
        if (btnNext) btnNext.addEventListener('click', () => next());
        document.addEventListener('keydown', (e) => {
          const target = e.target;
          const tag =
            target && target.tagName ? String(target.tagName).toUpperCase() : '';
          const isTyping =
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            (target && target.isContentEditable);
          if (isTyping) return;
          if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
          if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
          if (e.key === 'Home') { e.preventDefault(); show(0); }
          if (e.key === 'End') { e.preventDefault(); show(slides.length - 1); }
          if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); }
          if (e.key === 'Escape' && document.fullscreenElement) { e.preventDefault(); document.exitFullscreen(); }
        });
        const m = location.hash.match(/slide=(\d+)/);
        if (m) idx = clamp(parseInt(m[1], 10));
        show(idx);
      })();
    </script>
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
