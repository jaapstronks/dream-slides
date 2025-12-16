import { escapeHtml } from './helpers.js';

export function renderEmbedHtmlDocument({
  title,
  docLang,
  totalSlides,
  publishId,
  ui,
  slidesHtml,
  boot,
} = {}) {
  const safeTitle = escapeHtml(title || 'Presentation');
  const safeLang = escapeHtml(docLang || 'nl');
  const safePublishId = escapeHtml(publishId || '');
  const safeUi = escapeHtml(ui || 'default');

  return `<!doctype html>
<html lang="${safeLang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <meta name="robots" content="noindex,nofollow" />
    <!-- Google Tag Manager -->
    <script>
      (function (w, d, s, l, i) {
        w[l] = w[l] || [];
        w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
        var f = d.getElementsByTagName(s)[0],
          j = d.createElement(s),
          dl = l != 'dataLayer' ? '&l=' + l : '';
        j.async = true;
        j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i + dl;
        f.parentNode.insertBefore(j, f);
      })(window, document, 'script', 'dataLayer', 'GTM-MKH7DZD5');
    </script>
    <!-- End Google Tag Manager -->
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
         Render into a fixed 1920x1080 "design box" and scale that into the available stage.
         This matches presenter/export sizing most closely and avoids embed-only layout drift. */
      .embed-shell {
        --embed-design-w: 1920;
        --embed-design-h: 1080;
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
    <!-- Google Tag Manager (noscript) -->
    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-MKH7DZD5" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
    <!-- End Google Tag Manager (noscript) -->
    <div class="embed-shell" data-publish-id="${safePublishId}" data-ui="${safeUi}">
      <main id="deck" class="embed-deck deck" role="main" aria-label="Embedded presentation">
        <div class="deck-stage">
          ${slidesHtml || ''}
        </div>
      </main>
      <div class="embed-controls" id="embedControls">
        <button class="embed-btn" id="btnPrev" type="button" aria-label="Previous slide">Prev</button>
        <div class="embed-progress" id="progressText" aria-hidden="true">1 / ${Number(
          totalSlides || 0
        )}</div>
        <button class="embed-btn" id="btnNext" type="button" aria-label="Next slide">Next</button>
        <button class="embed-btn" id="btnFs" type="button" aria-label="Fullscreen">Fullscreen</button>
      </div>
    </div>
    <script>
      (function() {
        const EMBED_SOURCE = 'presentation-system-embed';
        const boot = ${JSON.stringify(boot || {})};
${RUNTIME_SCRIPT_BODY}
      })();
    </script>
  </body>
</html>`;
}

// NOTE: kept as a template literal so this file is still mostly "data".
// It intentionally avoids referencing outer-scope variables except `boot`.
const RUNTIME_SCRIPT_BODY = `
        // Step-by-step reveal (cards first; otherwise body fragments)
        function getBodyEl(section) {
          return (section && section.querySelector && section.querySelector('.slide-content .body, .slide-image-text .copy .body')) || null;
        }
        function collectCardsForSlide(section) {
          if (!section || !section.querySelectorAll) return [];
          const stack = Array.from(section.querySelectorAll('.slide-card-stack .card-stack-row'));
          if (stack.length) return stack;
          const iconCards = Array.from(section.querySelectorAll('.slide-icon-card-grid .icon-card:not(.is-empty)'));
          if (iconCards.length) return iconCards;
          return [];
        }
        function applyCardsVisibility(section, shownCount) {
          const cards = collectCardsForSlide(section);
          for (let i = 0; i < cards.length; i += 1) {
            cards[i].classList.toggle('sb-step-hidden', i >= shownCount);
          }
        }
        function collectFragmentsForSlide(section) {
          const body = getBodyEl(section);
          if (!body) return [];
          const lis = Array.from(body.querySelectorAll('li'));
          const ps = Array.from(body.querySelectorAll('p')).filter((p) => !p.closest('li'));
          const all = lis.concat(ps).sort((a, b) => {
            if (a === b) return 0;
            const pos = a.compareDocumentPosition(b);
            if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
            if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
            return 0;
          });
          return all.filter((el) => String(el.textContent || '').trim().length > 0);
        }
        function applyFragmentsVisibility(section, shownCount) {
          const body = getBodyEl(section);
          if (!body) return;
          const frags = collectFragmentsForSlide(section);
          for (let i = 0; i < frags.length; i += 1) {
            frags[i].style.display = i < shownCount ? '' : 'none';
          }
          const lists = Array.from(body.querySelectorAll('ul, ol'));
          for (const list of lists) {
            const anyVisible = Array.from(list.querySelectorAll('li')).some((li) => li.style.display !== 'none');
            list.style.display = anyVisible ? '' : 'none';
          }
        }
        function getStepMode(section) {
          const cards = collectCardsForSlide(section);
          if (cards.length) return 'cards';
          const body = getBodyEl(section);
          if (body) return 'body';
          return null;
        }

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
        let stepIdx = 0;

        // Wrap slide content in a scaling container so px-based layouts (cards/team/etc)
        // scale down cleanly inside small embeds (instead of overflowing/cropping).
        // Use the same 1920x1080 design box as presenter/export so layout matches.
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
          // Move all slide markup into the design container
          while (section.firstChild) design.appendChild(section.firstChild);
          center.appendChild(design);
          section.appendChild(center);
        }

        let lastStageW = 0;
        let lastStageH = 0;
        function applyScale() {
          if (!stage || !deck) return;
          // First: size the stage to fit a 16:9 viewport inside the available deck area.
          const deckRect = deck.getBoundingClientRect();
          const deckW = deckRect.width || 0;
          const deckH = deckRect.height || 0;
          if (!deckW || !deckH) return;
          const stageW = Math.min(deckW, deckH * 16 / 9);
          const stageH = Math.min(deckH, deckW * 9 / 16);
          // Avoid triggering resize loops (notably on iOS Safari) by only writing when changed.
          if (Math.abs(stageW - lastStageW) > 0.25) {
            stage.style.width = stageW + 'px';
            lastStageW = stageW;
          }
          if (Math.abs(stageH - lastStageH) > 0.25) {
            stage.style.height = stageH + 'px';
            lastStageH = stageH;
          }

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

          // Reset stepping *before* activating the slide to avoid a visible "flash"
          // where cards briefly render and then get hidden (they have transitions).
          stepIdx = 0;
          const mode = getStepMode(active);
          if (!mode) {
            applyFragmentsVisibility(active, Number.POSITIVE_INFINITY);
            applyCardsVisibility(active, Number.POSITIVE_INFINITY);
          } else if (mode === 'body') {
            applyCardsVisibility(active, Number.POSITIVE_INFINITY);
            applyFragmentsVisibility(active, 0);
          } else if (mode === 'cards') {
            applyFragmentsVisibility(active, Number.POSITIVE_INFINITY);
            applyCardsVisibility(active, 0);
          }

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

        function next() {
          const section = slides[state.slideIndex];
          const mode = getStepMode(section);
          if (mode === 'body') {
            const frags = collectFragmentsForSlide(section);
            if (stepIdx < frags.length) {
              stepIdx += 1;
              applyFragmentsVisibility(section, stepIdx);
              updateUi();
              return;
            }
          }
          if (mode === 'cards') {
            const cards = collectCardsForSlide(section);
            if (stepIdx < cards.length) {
              stepIdx += 1;
              applyCardsVisibility(section, stepIdx);
              updateUi();
              return;
            }
          }
          show(state.slideIndex + 1);
        }
        function prev() {
          const section = slides[state.slideIndex];
          const mode = getStepMode(section);
          if (mode === 'body') {
            if (stepIdx > 0) {
              stepIdx -= 1;
              applyFragmentsVisibility(section, stepIdx);
              updateUi();
              return;
            }
          }
          if (mode === 'cards') {
            if (stepIdx > 0) {
              stepIdx -= 1;
              applyCardsVisibility(section, stepIdx);
              updateUi();
              return;
            }
          }
          show(state.slideIndex - 1);
        }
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
            const origin = String(event?.origin || '');
            if (!isAllowedOrigin(origin)) return;
            const data = event?.data || {};
            if (!data || typeof data !== 'object') return;
            if (String(data.source || '') !== EMBED_SOURCE) return;
            const type = String(data.type || '');
            if (type === 'NEXT') next();
            else if (type === 'PREV') prev();
            else if (type === 'GOTO') goToSlide(data?.payload?.slideIndex);
            else if (type === 'SET_CONTROLS') setControlsVisible(!!data?.payload?.controls);
            else if (type === 'FULLSCREEN') toggleFullscreen();
          } catch (e) {
            // ignore
          }
        });

        // Boot: start position
        const startRaw = (boot?.options?.start ?? 0);
        const startIdx = Math.max(0, Math.min(slides.length - 1, parseIntSafe(startRaw, 0)));
        show(startIdx, { silent: true });
        updateUi();
        applyScale();
        safePost('READY', { slideIndex: state.slideIndex, slideId: state.slideId, totalSlides: state.totalSlides });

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
        // NOTE: Avoid observing the stage element with ResizeObserver because applyScale() mutates stage size,
        // which can cause tight resize loops and crashes on mobile Safari.
`;


