import { renderSlideHtml } from '../../shared/slide-types.js';
import { initPollSlides } from './poll-slide-runtime.js';
import { initFollowInviteSlides } from './follow-invite-runtime.js';

let bunnyPlayerJsPromise = null;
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
          new globalThis.playerjs.Player(iframe);
        } catch {
          // ignore
        }
      }
    })
    .catch(() => {
      // ignore
    });
}

export function renderSlideElement(slide, { mode } = {}) {
  const wrap = document.createElement('div');
  wrap.innerHTML = renderSlideHtml(slide, { mode }).trim();
  const el = wrap.firstElementChild;
  if (!el)
    throw new Error(
      'renderSlideHtml returned empty markup'
    );
  // Thumbnails should never spin up video SDKs (and should never autoplay).
  if (mode !== 'thumb') initVideoEmbeds(el);
  if (mode !== 'thumb') initPollSlides(el);
  if (mode !== 'thumb') initFollowInviteSlides(el);
  return el;
}
