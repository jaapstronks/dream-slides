import { renderSlideHtml } from './render-slide.js';

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function detectLang(pres) {
  const slides = Array.isArray(pres?.slides)
    ? pres.slides
    : [];
  for (const s of slides) {
    const lang = s?.content?.lang;
    if (lang === 'en') return 'en';
    if (lang === 'nl') return 'nl';
  }
  return 'nl';
}

function slideA11yLabel(slide, idx, total) {
  const n = Number(idx || 0) + 1;
  const t = Math.max(0, Number(total || 0) || 0);
  const type = String(slide?.type || '');
  const c =
    slide?.content && typeof slide.content === 'object'
      ? slide.content
      : {};
  const titleKeys = ['title', 'authorName', 'label'];
  let title = '';
  for (const k of titleKeys) {
    if (typeof c?.[k] === 'string' && c[k].trim()) {
      title = c[k].trim();
      break;
    }
  }
  if (
    !title &&
    typeof c?.caption === 'string' &&
    c.caption.trim()
  )
    title = c.caption.trim();
  if (!title && type === 'payoff-slide') title = 'Payoff';
  if (!title && type === 'stock-team-overview-slide')
    title = 'Team overview';
  const prefix = t ? `Slide ${n} of ${t}` : `Slide ${n}`;
  return title ? `${prefix}: ${title}` : prefix;
}

function parseBoolParam(v, fallback) {
  if (v == null) return fallback;
  const s = String(v).trim();
  if (s === '1' || s.toLowerCase() === 'true') return true;
  if (s === '0' || s.toLowerCase() === 'false')
    return false;
  return fallback;
}

function parseUiParam(v, fallback = 'default') {
  const s = String(v || '')
    .trim()
    .toLowerCase();
  if (s === 'min') return 'min';
  if (s === 'default') return 'default';
  return fallback;
}

function parseAllowedOriginsParam(v) {
  const raw = String(v || '').trim();
  if (!raw) return [];
  if (raw === '*') return ['*'];
  // URLSearchParams already decodes, so a comma-separated list is safe.
  const parts = raw
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  return parts;
}

export function buildEmbedHtml(
  repoRoot,
  pres,
  {
    publishId = '',
    controls = true,
    start = 0,
    loop = false,
    ui = 'default',
    allowFullscreen = true,
    allowedOrigins = [],
  } = {}
) {
  const slides = Array.isArray(pres?.slides)
    ? pres.slides
    : [];
  const title = escapeHtml(pres?.title || 'Presentation');
  const docLang = escapeHtml(detectLang(pres));
  const totalSlides = slides.length || 0;
  const safePublishId = escapeHtml(publishId || '');

  const slidesHtml = slides
    .map((s, i) => {
      const label = escapeHtml(
        slideA11yLabel(s, i, totalSlides)
      );
      const isFirst = i === 0;
      const inertAttr = isFirst ? '' : ' inert';
      const activeClass = isFirst ? ' is-active' : '';
      const ariaHidden = isFirst ? 'false' : 'true';
      return `<section id="slide-${
        i + 1
      }" class="deck-slide${activeClass}" data-slide-id="${escapeHtml(
        s.id
      )}" data-slide-index="${i}" role="group" aria-roledescription="slide" aria-label="${label}" aria-hidden="${ariaHidden}" tabindex="-1"${inertAttr}>${renderSlideHtml(
        s
      )}</section>`;
    })
    .join('\n');

  // Values used by the runtime script
  const boot = {
    publishId: String(publishId || ''),
    totalSlides,
    options: {
      controls: !!controls,
      loop: !!loop,
      start: Number(start || 0) || 0,
      ui: ui === 'min' ? 'min' : 'default',
      allowFullscreen: !!allowFullscreen,
      allowedOrigins: Array.isArray(allowedOrigins)
        ? allowedOrigins
        : [],
    },
  };

  return `<!doctype html>
<html lang="${docLang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="robots" content="noindex,nofollow" />
    <script src="https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js" defer data-bunny-playerjs="1"></script>
    <link rel="stylesheet" href="/css/ciiic-base.css" />
    <link rel="stylesheet" href="/client/styles/base.css" />
    <link rel="stylesheet" href="/client/styles/theme.css" />
    <link rel="stylesheet" href="/client/styles/slides.css" />
    <style>
      html, body {
        height: 100%;
        margin: 0;
        background: #000;
      }
      body.embed-body {
        overflow: hidden;
      }
      /* Important: when controls are visible, the deck is shorter than the viewport.
         So the stage must size to the available deck area (not 100vh), otherwise it gets clipped. */
      .embed-shell .embed-deck {
        height: 100%;
        width: 100%;
        min-height: 0;
        min-width: 0;
      }
      .embed-shell .deck-stage {
        /* Sized by JS to fit 16:9 into the available deck area. */
        width: 100%;
        height: 100%;
        flex: 0 0 auto;
      }
      /* Scale slide contents to fit small embeds.
         We render at a higher design resolution for sharpness, but keep a logical 1600x900
         box (scaled inside the design box) so existing slide CSS keeps its proportions. */
      .embed-shell {
        --embed-design-w: 1920;
        --embed-design-h: 1080;
        --embed-logical-w: 1600;
        --embed-logical-h: 900;
        --embed-logical-scale: calc(
          var(--embed-design-w) / var(--embed-logical-w)
        );
      }
      .deck-slide {
        overflow: hidden;
      }
      .embed-scale-center {
        position: absolute;
        left: 50%;
        top: 50%;
        /* width/height and negative margins are set in JS based on scale */
        will-change: width, height, margin-left, margin-top;
      }
      .embed-scale-design {
        width: calc(var(--embed-design-w) * 1px);
        height: calc(var(--embed-design-h) * 1px);
        position: relative;
        overflow: hidden;
        transform-origin: 0 0;
        will-change: transform;
      }
      .embed-scale-logical {
        width: calc(var(--embed-logical-w) * 1px);
        height: calc(var(--embed-logical-h) * 1px);
        transform: scale(var(--embed-logical-scale));
        transform-origin: 0 0;
      }
      .embed-shell {
        height: 100vh;
        width: 100vw;
        display: grid;
        grid-template-rows: 1fr auto;
      }
      .embed-deck {
        grid-row: 1;
        position: relative;
      }
      .embed-controls {
        grid-row: 2;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 10px 12px;
        background: rgba(0, 0, 0, 0.42);
        border-top: 1px solid rgba(255, 255, 255, 0.12);
      }
      .embed-controls.is-hidden {
        display: none;
      }
      .embed-btn {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(0, 0, 0, 0.18);
        color: rgba(255, 255, 255, 0.92);
        border-radius: 999px;
        padding: 8px 12px;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        user-select: none;
      }
      .embed-btn:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .embed-progress {
        font-size: 14px;
        color: rgba(255, 255, 255, 0.8);
        min-width: 84px;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      /* Minimal UI: keep deck full height (no control row). */
      .embed-shell[data-ui="min"] {
        grid-template-rows: 1fr;
      }
      .embed-shell[data-ui="min"] .embed-controls {
        display: none !important;
      }
    </style>
  </head>
  <body class="embed-body">
    <div class="embed-shell" data-publish-id="${safePublishId}" data-ui="${escapeHtml(
    ui
  )}">
      <main id="deck" class="embed-deck deck" role="main" aria-label="Embedded presentation">
        <div class="deck-stage">
          ${slidesHtml}
        </div>
      </main>
      <div class="embed-controls" id="embedControls">
        <button class="embed-btn" id="btnPrev" type="button" aria-label="Previous slide">Prev</button>
        <div class="embed-progress" id="progressText" aria-hidden="true">1 / ${totalSlides}</div>
        <button class="embed-btn" id="btnNext" type="button" aria-label="Next slide">Next</button>
        <button class="embed-btn" id="btnFs" type="button" aria-label="Fullscreen">Fullscreen</button>
      </div>
    </div>
    <script>
      (function() {
        const EMBED_SOURCE = 'presentation-system-embed';
        const boot = ${JSON.stringify(boot)};
        const allowedOrigins = Array.isArray(boot?.options?.allowedOrigins) ? boot.options.allowedOrigins : [];
        const allowAllOrigins = allowedOrigins.includes('*');

        function parseIntSafe(v, fallback) {
          const n = Number(v);
          if (!Number.isFinite(n)) return fallback;
          return Math.trunc(n);
        }
        function clamp(n) {
          const total = boot.totalSlides || 0;
          if (total <= 0) return 0;
          return Math.max(0, Math.min(total - 1, n));
        }
        function isAllowedOrigin(origin) {
          if (allowAllOrigins) return true;
          if (!allowedOrigins.length) return true; // fallback for direct <iframe> usage without SDK
          return allowedOrigins.includes(origin);
        }
        function safePost(type, payload) {
          try {
            const msg = { source: EMBED_SOURCE, type: String(type || ''), payload: payload || {} };
            const targetOrigin =
              allowedOrigins.length === 1 && !allowAllOrigins ? allowedOrigins[0] : '*';
            if (window.parent && window.parent !== window) window.parent.postMessage(msg, targetOrigin);
          } catch (e) {
            // ignore
          }
        }

        const deck = document.getElementById('deck');
        const controlsEl = document.getElementById('embedControls');
        const slides = Array.from(document.querySelectorAll('.deck-slide'));
        const stage = document.querySelector('.deck-stage');
        const btnPrev = document.getElementById('btnPrev');
        const btnNext = document.getElementById('btnNext');
        const btnFs = document.getElementById('btnFs');
        const progressText = document.getElementById('progressText');

        const state = {
          slideIndex: 0,
          slideId: slides[0] ? String(slides[0].dataset.slideId || '') : '',
          totalSlides: slides.length,
        };

        // Wrap slide content in a scaling container so px-based layouts (cards/team/etc)
        // scale down cleanly inside small embeds (instead of overflowing/cropping).
        // Use a higher design resolution so fullscreen uses less upscaling (less blur),
        // but keep a logical 1600x900 layout box so CSS proportions stay consistent.
        const DESIGN_W = 1920;
        const DESIGN_H = 1080;
        for (const section of slides) {
          const existing = section.firstElementChild;
          if (!existing) continue;
          // If we've already wrapped, skip (idempotent).
          if (existing.classList && existing.classList.contains('embed-scale-center')) continue;
          const center = document.createElement('div');
          center.className = 'embed-scale-center';
          const design = document.createElement('div');
          design.className = 'embed-scale-design';
          const logical = document.createElement('div');
          logical.className = 'embed-scale-logical';
          // Move all slide markup into logical container
          while (section.firstChild) logical.appendChild(section.firstChild);
          design.appendChild(logical);
          center.appendChild(design);
          section.appendChild(center);
        }

        function applyScale() {
          if (!stage || !deck) return;
          // First: size the stage to fit a 16:9 viewport inside the available deck area.
          const deckRect = deck.getBoundingClientRect();
          const deckW = deckRect.width || 0;
          const deckH = deckRect.height || 0;
          if (!deckW || !deckH) return;
          const stageW = Math.min(deckW, deckH * 16 / 9);
          const stageH = Math.min(deckH, deckW * 9 / 16);
          stage.style.width = stageW + 'px';
          stage.style.height = stageH + 'px';

          const rect = stage.getBoundingClientRect();
          const w = rect.width || 0;
          const h = rect.height || 0;
          if (!w || !h) return;
          const rawScale = Math.min(w / DESIGN_W, h / DESIGN_H);
          // Quantize to device pixels to reduce transform blur (especially noticeable in fullscreen),
          // without ever rounding the scale down to 0 on small embeds.
          const dpr = Math.max(
            1,
            Number(window.devicePixelRatio || 1) || 1
          );
          const scaledW = Math.max(
            1,
            Math.round(DESIGN_W * rawScale * dpr) / dpr
          );
          const scaledH = Math.max(
            1,
            Math.round(DESIGN_H * rawScale * dpr) / dpr
          );
          const scale = scaledW / DESIGN_W;
          const centers = document.querySelectorAll('.embed-scale-center');
          for (const c of centers) {
            const center = c;
            const design = center.querySelector('.embed-scale-design');
            center.style.width = scaledW + 'px';
            center.style.height = scaledH + 'px';
            center.style.marginLeft = (-scaledW / 2) + 'px';
            center.style.marginTop = (-scaledH / 2) + 'px';
            if (design) design.style.transform = 'scale(' + scale + ')';
          }
        }

        function setControlsVisible(on) {
          const enabled = !!on;
          const minUi = (boot?.options?.ui || 'default') === 'min';
          if (!controlsEl) return;
          controlsEl.classList.toggle('is-hidden', !enabled || minUi);
        }

        function toggleInert(el, on) {
          try {
            if (on) el.setAttribute('inert', '');
            else el.removeAttribute('inert');
          } catch {}
        }
        function setAriaHidden(el, hidden) {
          try { el.setAttribute('aria-hidden', hidden ? 'true' : 'false'); } catch {}
        }

        function updateUi() {
          const total = slides.length || 0;
          const i = state.slideIndex || 0;
          if (progressText) progressText.textContent = (total ? (i + 1) : 0) + ' / ' + total;
          if (btnPrev) btnPrev.disabled = !boot.options.loop && i <= 0;
          if (btnNext) btnNext.disabled = !boot.options.loop && i >= total - 1;
          if (btnFs) btnFs.style.display = boot.options.allowFullscreen ? '' : 'none';
        }

        function show(i, { silent } = {}) {
          const total = slides.length || 0;
          if (!total) return;
          let next = clamp(i);
          if (boot.options.loop) {
            if (i < 0) next = total - 1;
            else if (i >= total) next = 0;
          }
          state.slideIndex = next;
          const active = slides[next];
          state.slideId = active ? String(active.dataset.slideId || '') : '';

          for (let j = 0; j < slides.length; j += 1) {
            const s = slides[j];
            const isActive = j === next;
            s.classList.toggle('is-active', isActive);
            setAriaHidden(s, !isActive);
            toggleInert(s, !isActive);
            if (isActive) s.setAttribute('aria-current', 'true');
            else s.removeAttribute('aria-current');
          }

          // Keep URL hash in sync (handy for manual sharing/debugging).
          try { history.replaceState(null, '', '#slide=' + next); } catch {}

          updateUi();

          if (!silent) safePost('SLIDE_CHANGE', { slideIndex: state.slideIndex, slideId: state.slideId });
        }

        function next() { show(state.slideIndex + 1); }
        function prev() { show(state.slideIndex - 1); }
        function goToSlide(i) { show(parseIntSafe(i, 0)); }

        function toggleFullscreen() {
          if (!boot.options.allowFullscreen) return;
          const root = document.documentElement;
          try {
            if (!document.fullscreenElement) {
              const p = (root.requestFullscreen && root.requestFullscreen());
              if (p && p.catch) p.catch(() => {});
            } else {
              const p = (document.exitFullscreen && document.exitFullscreen());
              if (p && p.catch) p.catch(() => {});
            }
          } catch {}
        }

        // Controls
        if (btnPrev) btnPrev.addEventListener('click', () => prev());
        if (btnNext) btnNext.addEventListener('click', () => next());
        if (btnFs) btnFs.addEventListener('click', () => toggleFullscreen());
        setControlsVisible(boot.options.controls);

        // Keyboard navigation when focused
        if (deck) {
          deck.tabIndex = 0;
          deck.addEventListener('keydown', (e) => {
            if (!e || e.defaultPrevented) return;
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const key = e.key;
            if (key === 'ArrowRight' || key === 'PageDown') { e.preventDefault(); next(); return; }
            if (key === 'ArrowLeft' || key === 'PageUp') { e.preventDefault(); prev(); return; }
            if (key === 'Home') { e.preventDefault(); goToSlide(0); return; }
            if (key === 'End') { e.preventDefault(); goToSlide(slides.length - 1); return; }
            if (key === ' ') { e.preventDefault(); next(); return; }
            if (key && key.toLowerCase && key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); return; }
          });
          deck.addEventListener('pointerdown', () => {
            try { deck.focus({ preventScroll: true }); } catch { deck.focus(); }
          });
        }

        // Touch / swipe navigation
        let swipe = null;
        const SWIPE_MIN = 40;
        if (deck) {
          deck.addEventListener('pointerdown', (e) => {
            if (!e || e.pointerType === 'mouse') return;
            swipe = { x0: e.clientX, y0: e.clientY, id: e.pointerId };
          });
          deck.addEventListener('pointerup', (e) => {
            if (!swipe || !e || e.pointerId !== swipe.id) return;
            const dx = e.clientX - swipe.x0;
            const dy = e.clientY - swipe.y0;
            swipe = null;
            if (Math.abs(dx) < SWIPE_MIN) return;
            if (Math.abs(dx) < Math.abs(dy)) return;
            if (dx < 0) next();
            else prev();
          });
          deck.addEventListener('pointercancel', () => { swipe = null; });
        }

        // postMessage: parent -> iframe
        window.addEventListener('message', (event) => {
          try {
            if (!event) return;
            if (event.source !== window.parent) return;
            if (!isAllowedOrigin(event.origin)) return;
            const data = event.data;
            if (!data || typeof data !== 'object') return;
            if (data.source !== EMBED_SOURCE) return;
            const type = String(data.type || '');
            const payload = data.payload && typeof data.payload === 'object' ? data.payload : {};
            if (type === 'NEXT') return next();
            if (type === 'PREV') return prev();
            if (type === 'GOTO') return goToSlide(payload.slideIndex);
            if (type === 'GET_STATE') return safePost('STATE', { slideIndex: state.slideIndex, slideId: state.slideId, totalSlides: state.totalSlides });
            if (type === 'SET_OPTIONS') {
              if ('controls' in payload) boot.options.controls = !!payload.controls;
              if ('loop' in payload) boot.options.loop = !!payload.loop;
              if ('start' in payload) boot.options.start = parseIntSafe(payload.start, boot.options.start);
              if ('ui' in payload) boot.options.ui = (String(payload.ui || '').toLowerCase() === 'min') ? 'min' : 'default';
              if ('allowFullscreen' in payload) boot.options.allowFullscreen = !!payload.allowFullscreen;
              document.querySelector('.embed-shell')?.setAttribute('data-ui', boot.options.ui);
              setControlsVisible(boot.options.controls);
              updateUi();
              if ('start' in payload) show(boot.options.start);
              return;
            }
          } catch (e) {
            safePost('ERROR', { message: String(e && e.message ? e.message : e) });
          }
        });

        // Initial slide selection from URL hash or boot option.
        let initial = clamp(parseIntSafe(boot?.options?.start, 0));
        try {
          const m = String(location.hash || '').match(/slide=(\\d+)/);
          if (m && m[1] != null) initial = clamp(parseInt(m[1], 10));
        } catch {}
        applyScale();
        show(initial, { silent: true });
        safePost('READY', { publishId: boot.publishId, totalSlides: boot.totalSlides });
        // Emit first slide after READY so the parent can sync immediately.
        safePost('SLIDE_CHANGE', { slideIndex: state.slideIndex, slideId: state.slideId });

        // Keep scale correct on resize/fullscreen/orientation changes.
        let raf = 0;
        function scheduleScale() {
          if (raf) return;
          raf = requestAnimationFrame(() => {
            raf = 0;
            applyScale();
          });
        }
        window.addEventListener('resize', scheduleScale);
        document.addEventListener('fullscreenchange', scheduleScale);
        if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleScale);
        if (stage && window.ResizeObserver) {
          try {
            const ro = new ResizeObserver(() => scheduleScale());
            ro.observe(stage);
          } catch (e) {}
        }
      })();
    </script>
  </body>
</html>`;
}

export function parseEmbedOptionsFromUrl(url) {
  const sp = url?.searchParams;
  const controls = parseBoolParam(
    sp?.get('controls'),
    true
  );
  const loop = parseBoolParam(sp?.get('loop'), false);
  const allowFullscreen = parseBoolParam(
    sp?.get('allowFullscreen'),
    true
  );
  const ui = parseUiParam(sp?.get('ui'), 'default');

  // start/slideIndex: both supported; prefer explicit start
  const startRaw =
    sp?.get('start') != null
      ? sp.get('start')
      : sp?.get('slideIndex');
  const start = Math.max(0, Number(startRaw || 0) || 0);

  const allowedOrigins = parseAllowedOriginsParam(
    sp?.get('allowedOrigins')
  );

  return {
    controls,
    loop,
    allowFullscreen,
    ui,
    start,
    allowedOrigins,
  };
}
