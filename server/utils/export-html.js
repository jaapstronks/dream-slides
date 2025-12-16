import fs from 'node:fs/promises';
import path from 'node:path';
import { renderSlideHtml } from './render-slide.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import {
  buildEmbeddedFontCss,
  stripFontFacesFromCss,
} from './embed-fonts.js';
import { readCssWithImports } from './read-css-with-imports.js';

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

export async function buildStandaloneHtml(
  repoRoot,
  pres,
  { headHtml = '' } = {}
) {
  const baseCss = await readTextIfExists(
    path.join(repoRoot, 'css', 'ciiic-base.css')
  );
  const appCss = await readCssWithImports(
    repoRoot,
    path.join(repoRoot, 'client', 'styles', 'base.css')
  );
  const themeCss = await readTextIfExists(
    path.join(repoRoot, 'client', 'styles', 'theme.css')
  );
  const slidesCss = await readCssWithImports(
    repoRoot,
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
      (s, i) => {
        const total = slides.length || 0;
        const label = escapeHtml(
          slideA11yLabel(s, i, total)
        );
        const isFirst = i === 0;
        const inertAttr = isFirst ? '' : ' inert';
        const activeClass = isFirst ? ' is-active' : '';
        const ariaHidden = isFirst ? 'false' : 'true';
        return `<section id="slide-${i + 1}" class="deck-slide${activeClass}" data-slide-id="${escapeHtml(
          s.id
        )}" data-slide-index="${i}" role="group" aria-roledescription="slide" aria-label="${label}" aria-hidden="${ariaHidden}" tabindex="-1"${inertAttr}>${renderSlideHtml(
          s
        )}</section>`;
      }
    )
    .join('\n');
  slidesHtml = await embedImgSrcDataUrls(
    repoRoot,
    slidesHtml
  );
  const title = escapeHtml(pres.title || 'Presentation');
  const extraHead = String(headHtml || '').trim();
  const docLang = escapeHtml(detectLang(pres));

  return `<!doctype html>
<html lang="${docLang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    ${extraHead}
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
    <script src="https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js" data-bunny-playerjs="1"></script>
    <style>
${fontCss}
${stripFontFacesFromCss(baseCss)}
${stripFontFacesFromCss(appCss)}
${themeCss}
${slidesCss}
    </style>
  </head>
  <body class="export-body">
    <!-- Google Tag Manager (noscript) -->
    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-MKH7DZD5" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
    <!-- End Google Tag Manager (noscript) -->
    <a class="skip-link" href="#deck">Skip to slides</a>
    <div class="presenter-shell">
      <header class="presenter-topbar">
        <div class="presenter-title">${title}</div>
        <div class="presenter-actions">
          <button class="btn btn-secondary" id="btnPrev" type="button" aria-label="Previous slide">←</button>
          <button class="btn btn-secondary" id="btnNext" type="button" aria-label="Next slide">→</button>
          <button class="btn btn-secondary" id="btnFs" type="button" aria-label="Fullscreen">⛶</button>
        </div>
      </header>
      <main id="deck" class="deck" role="main" aria-label="Presentation" aria-describedby="deckStatus">
        <div class="deck-stage">
          ${slidesHtml}
        </div>
        <div id="deckStatus" class="sr-only" role="status" aria-live="polite"></div>
      </main>
      <footer class="presenter-progress">
        <div id="progressText" class="presenter-progress-text" aria-hidden="true"></div>
        <div class="presenter-progress-bar" aria-hidden="true"><div id="progressFill" class="presenter-progress-fill"></div></div>
        <div id="progressBar" class="sr-only" role="progressbar" aria-label="Slide progress" aria-valuemin="1" aria-valuemax="1" aria-valuenow="1" aria-valuetext="Slide 1"></div>
      </footer>
    </div>
    <script>
      (function() {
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

        const deckTitleBase = document.title;
        const deck = document.getElementById('deck');
        const stage = document.querySelector('.deck-stage');
        const slides = Array.from(document.querySelectorAll('.deck-slide'));
        const btnPrev = document.getElementById('btnPrev');
        const btnNext = document.getElementById('btnNext');
        const btnFs = document.getElementById('btnFs');
        let idx = 0;
        let stepIdx = 0;
        function clamp(n) { return Math.max(0, Math.min(slides.length - 1, n)); }
        function isTypingTarget(el) {
          const t = el && el.nodeType === 1 ? el : null;
          if (!t) return false;
          if (t.isContentEditable) return true;
          const tag = (t.tagName || '').toLowerCase();
          if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
          const role = String(t.getAttribute && t.getAttribute('role') || '').toLowerCase();
          if (role === 'textbox' || role === 'searchbox' || role === 'combobox') return true;
          return false;
        }
        function toggleInert(el, on) {
          try {
            if (on) el.setAttribute('inert', '');
            else el.removeAttribute('inert');
          } catch (e) {
            // ignore
          }
        }
        function setAriaHidden(el, hidden) {
          el.setAttribute('aria-hidden', hidden ? 'true' : 'false');
        }
        function getSlideLabel(el) {
          return String(el && el.getAttribute && el.getAttribute('aria-label') || '').trim();
        }

        // Scale slide contents down cleanly for small viewports (mobile), so px-based layouts don't overflow.
        // We render into a design box and scale it into the available 16:9 stage.
        const DESIGN_W = 1920;
        const DESIGN_H = 1080;
        for (const section of slides) {
          const existing = section.firstElementChild;
          if (!existing) continue;
          if (existing.classList && existing.classList.contains('sb-scale-center')) continue;
          const center = document.createElement('div');
          center.className = 'sb-scale-center';
          const design = document.createElement('div');
          design.className = 'sb-scale-design';
          while (section.firstChild) design.appendChild(section.firstChild);
          center.appendChild(design);
          section.appendChild(center);
        }
        function applyScale() {
          if (!stage) return;
          const rect = stage.getBoundingClientRect();
          const w = rect.width || 0;
          const h = rect.height || 0;
          if (!w || !h) return;
          const rawScale = Math.min(w / DESIGN_W, h / DESIGN_H);
          const dpr = Math.max(1, Number(window.devicePixelRatio || 1) || 1);
          const scaledW = Math.max(1, Math.round(DESIGN_W * rawScale * dpr) / dpr);
          const scaledH = Math.max(1, Math.round(DESIGN_H * rawScale * dpr) / dpr);
          const scale = scaledW / DESIGN_W;
          const centers = document.querySelectorAll('.sb-scale-center');
          for (const c of centers) {
            const center = c;
            const design = center.querySelector('.sb-scale-design');
            center.style.width = scaledW + 'px';
            center.style.height = scaledH + 'px';
            center.style.marginLeft = (-scaledW / 2) + 'px';
            center.style.marginTop = (-scaledH / 2) + 'px';
            if (design) design.style.transform = 'scale(' + scale + ')';
          }
        }

        function show(i, { moveFocus = false } = {}) {
          idx = clamp(i);
          const active = slides[idx];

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

          slides.forEach((s, j) => {
            const isActive = j === idx;
            s.classList.toggle('is-active', isActive);
            setAriaHidden(s, !isActive);
            toggleInert(s, !isActive);
            if (isActive) s.setAttribute('aria-current', 'true');
            else s.removeAttribute('aria-current');
          });
          initVideoEmbeds(active);

          const txt = document.getElementById('progressText');
          const fill = document.getElementById('progressFill');
          if (txt) txt.textContent = (idx + 1) + ' / ' + slides.length;
          if (fill) fill.style.width = (slides.length ? ((idx + 1) / slides.length * 100) : 0) + '%';
          const status = document.getElementById('deckStatus');
          const label = getSlideLabel(active);
          if (status) status.textContent = label || ('Slide ' + (idx + 1) + ' of ' + slides.length);
          const pb = document.getElementById('progressBar');
          if (pb) {
            pb.setAttribute('aria-valuemin', '1');
            pb.setAttribute('aria-valuemax', String(Math.max(1, slides.length)));
            pb.setAttribute('aria-valuenow', String(Math.max(1, idx + 1)));
            pb.setAttribute('aria-valuetext', label || ('Slide ' + (idx + 1) + ' of ' + slides.length));
          }
          // Help screen readers and browser history: keep title in sync with slide.
          if (label) document.title = deckTitleBase + ' — ' + label;
          else document.title = deckTitleBase + ' — Slide ' + (idx + 1);
          history.replaceState(null, '', '#slide=' + idx);
          if (moveFocus && active && typeof active.focus === 'function') {
            try { active.focus({ preventScroll: true }); } catch (e) { active.focus(); }
          }
          applyScale();
          if (btnPrev) btnPrev.disabled = idx <= 0;
          if (btnNext) {
            const section = slides[idx];
            const m = getStepMode(section);
            const canStep =
              (m === 'body' && stepIdx < collectFragmentsForSlide(section).length) ||
              (m === 'cards' && stepIdx < collectCardsForSlide(section).length);
            btnNext.disabled = !canStep && idx >= slides.length - 1;
          }
        }
        function next() {
          const section = slides[idx];
          const mode = getStepMode(section);
          if (mode === 'body') {
            const frags = collectFragmentsForSlide(section);
            if (stepIdx < frags.length) {
              stepIdx += 1;
              applyFragmentsVisibility(section, stepIdx);
              if (btnNext) btnNext.disabled = !(stepIdx < frags.length) && idx >= slides.length - 1;
              return;
            }
          }
          if (mode === 'cards') {
            const cards = collectCardsForSlide(section);
            if (stepIdx < cards.length) {
              stepIdx += 1;
              applyCardsVisibility(section, stepIdx);
              if (btnNext) btnNext.disabled = !(stepIdx < cards.length) && idx >= slides.length - 1;
              return;
            }
          }
          show(idx + 1);
        }
        function prev() {
          const section = slides[idx];
          const mode = getStepMode(section);
          if (mode === 'body') {
            if (stepIdx > 0) {
              stepIdx -= 1;
              applyFragmentsVisibility(section, stepIdx);
              if (btnNext) btnNext.disabled = false;
              return;
            }
          }
          if (mode === 'cards') {
            if (stepIdx > 0) {
              stepIdx -= 1;
              applyCardsVisibility(section, stepIdx);
              if (btnNext) btnNext.disabled = false;
              return;
            }
          }
          show(idx - 1);
        }
        function toggleFullscreen() {
          const d = document.documentElement;
          if (!document.fullscreenElement) d.requestFullscreen && d.requestFullscreen();
          else document.exitFullscreen && document.exitFullscreen();
        }
        if (btnPrev) btnPrev.addEventListener('click', () => prev());
        if (btnNext) btnNext.addEventListener('click', () => next());
        if (btnFs) btnFs.addEventListener('click', () => toggleFullscreen());
        document.addEventListener('keydown', (e) => {
          if (e.defaultPrevented) return;
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          const activeEl = document.activeElement;
          const typing = isTypingTarget(activeEl);
          const key = e.key;

          // Navigation (avoid hijacking when typing or when focus is on an interactive element for Space)
          if (!typing && (key === 'ArrowRight' || key === 'PageDown')) { e.preventDefault(); next(); return; }
          if (!typing && (key === 'ArrowLeft' || key === 'PageUp')) { e.preventDefault(); prev(); return; }
          if (!typing && key === 'Home') { e.preventDefault(); show(0, { moveFocus: true }); return; }
          if (!typing && key === 'End') { e.preventDefault(); show(slides.length - 1, { moveFocus: true }); return; }

          // Space to advance only when focus isn't inside interactive content.
          const isBodyFocus = !activeEl || activeEl === document.body || activeEl === document.documentElement;
          if (!typing && key === ' ' && isBodyFocus) { e.preventDefault(); next(); return; }

          // Fullscreen
          if (key && key.toLowerCase && key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); return; }
          if (key === 'Escape' && document.fullscreenElement) { e.preventDefault(); document.exitFullscreen(); return; }
        });

        // Touch / swipe navigation (mobile-friendly)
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

        const m = location.hash.match(/slide=(\d+)/);
        if (m) idx = clamp(parseInt(m[1], 10));
        show(idx, { moveFocus: false });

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

function detectLang(pres) {
  const slides = Array.isArray(pres?.slides) ? pres.slides : [];
  for (const s of slides) {
    const lang = s?.content?.lang;
    if (lang === 'en') return 'en';
    if (lang === 'nl') return 'nl';
  }
  // Default: this project is primarily Dutch.
  return 'nl';
}

function slideA11yLabel(slide, idx, total) {
  const n = Number(idx || 0) + 1;
  const t = Math.max(0, Number(total || 0) || 0);
  const type = String(slide?.type || '');
  const c = slide?.content && typeof slide.content === 'object' ? slide.content : {};
  const titleKeys = ['title', 'authorName', 'label'];
  let title = '';
  for (const k of titleKeys) {
    if (typeof c?.[k] === 'string' && c[k].trim()) {
      title = c[k].trim();
      break;
    }
  }
  if (!title && typeof c?.caption === 'string' && c.caption.trim()) title = c.caption.trim();
  if (!title && type === 'payoff-slide') title = 'Payoff';
  if (!title && type === 'stock-team-overview-slide') title = 'Team overview';
  const prefix = t ? `Slide ${n} of ${t}` : `Slide ${n}`;
  return title ? `${prefix}: ${title}` : prefix;
}
