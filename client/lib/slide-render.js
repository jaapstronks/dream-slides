import { renderSlideHtml } from '../../shared/slide-types.js';
import { initPollSlides } from './poll-slide-runtime.js';
import { initFollowInviteSlides } from './follow-invite-runtime.js';
import { applyThemeVarsToElement } from './theme.js';

let bunnyPlayerJsPromise = null;
const playerMap = new WeakMap();
function ensureBunnyPlayerJs() {
  if (globalThis.playerjs?.Player) return Promise.resolve();
  if (bunnyPlayerJsPromise) return bunnyPlayerJsPromise;
  bunnyPlayerJsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[data-bunny-playerjs="1"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), {
        once: true,
      });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Player.js')),
        { once: true }
      );
      return;
    }
    const s = document.createElement('script');
    s.src =
      'https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js';
    s.async = true;
    s.dataset.bunnyPlayerjs = '1';
    s.addEventListener('load', () => resolve(), {
      once: true,
    });
    s.addEventListener(
      'error',
      () => reject(new Error('Failed to load Player.js')),
      { once: true }
    );
    document.head.append(s);
  });
  return bunnyPlayerJsPromise;
}

function initVideoEmbeds(rootEl) {
  if (!rootEl) return;
  const iframes = rootEl.querySelectorAll(
    '.slide-video iframe[data-bunny-playerjs="1"]'
  );
  if (!iframes.length) return;
  ensureBunnyPlayerJs()
    .then(() => {
      for (const iframe of iframes) {
        if (iframe.dataset.playerjsReady === '1') continue;
        iframe.dataset.playerjsReady = '1';
        try {
          // eslint-disable-next-line no-new
          const p = new globalThis.playerjs.Player(iframe);
          playerMap.set(iframe, p);
        } catch {
          // ignore
        }
      }
    })
    .catch(() => {
      // ignore
    });
}

export function pauseVideoEmbeds(rootEl) {
  if (!rootEl) return;
  const iframes = rootEl.querySelectorAll('.slide-video iframe');
  for (const iframe of iframes) {
    // Best-effort: pause via Player.js when available (Bunny)
    const p = playerMap.get(iframe);
    try {
      p?.pause?.();
    } catch {
      // ignore
    }
    // Hard stop: reset to non-autoplay src so hidden slides can't keep playing
    const noAuto = iframe?.dataset?.videoSrcNoautoplay;
    if (noAuto && iframe.getAttribute('src') !== noAuto) {
      iframe.setAttribute('src', noAuto);
    }
  }
}

export function activateVideoEmbeds(rootEl) {
  if (!rootEl) return;
  // Ensure Bunny Player.js is available for the active slide if needed.
  initVideoEmbeds(rootEl);

  const iframes = rootEl.querySelectorAll('.slide-video iframe');
  for (const iframe of iframes) {
    const wantsAuto = iframe?.dataset?.videoAutoplay === '1';
    const src =
      (wantsAuto && iframe?.dataset?.videoSrcAutoplay) ||
      iframe?.dataset?.videoSrcNoautoplay ||
      iframe.getAttribute('src') ||
      '';
    if (src && iframe.getAttribute('src') !== src) {
      iframe.setAttribute('src', src);
    }
  }
}

export function renderSlideElement(slide, { mode, theme } = {}) {
  const wrap = document.createElement('div');
  wrap.innerHTML = renderSlideHtml(slide, {
    mode,
    theme,
  }).trim();
  const el = wrap.firstElementChild;
  if (!el)
    throw new Error(
      'renderSlideHtml returned empty markup'
    );
  // Apply theme vars per slide so the application UI stays theme-independent.
  // (Vars are scoped to the slide element so multiple presentations can coexist.)
  if (theme) applyThemeVarsToElement(el, theme);
  // Thumbnails should never spin up video SDKs (and should never autoplay).
  if (mode !== 'thumb') initVideoEmbeds(el);
  if (mode !== 'thumb') initPollSlides(el);
  if (mode !== 'thumb') initFollowInviteSlides(el);
  return el;
}
