import { createQrDataUrl, renderQrToCanvas } from './poll.js';

function absUrlFor(relOrAbs) {
  const s = String(relOrAbs || '').trim();
  if (!s) return '';
  try {
    return new URL(s, location.origin).href;
  } catch {
    return s;
  }
}

export function initFollowInviteSlides(rootEl) {
  if (!rootEl?.querySelectorAll) return () => {};
  const cleanups = [];

  const canvases = [];
  try {
    if (rootEl.matches?.('canvas[data-follow-qr="1"]')) canvases.push(rootEl);
  } catch {}
  canvases.push(
    ...Array.from(rootEl.querySelectorAll('canvas[data-follow-qr="1"]'))
  );

  for (const canvas of canvases) {
    if (canvas.dataset.followInit === '1') continue;
    canvas.dataset.followInit = '1';

    const rel = String(canvas.dataset.followUrl || '').trim();
    const url = absUrlFor(rel);
    if (!url) continue;

    const rerender = () => {
      try {
        const ok = renderQrToCanvas(canvas, url, {
          maxPx: Math.min(560, Math.max(220, window.innerWidth - 40)),
        });
        if (ok) return;
        // Fallback: canvas rendering can fail in some contexts; use data URL image.
        const img = document.createElement('img');
        img.alt = 'QR code';
        img.src = createQrDataUrl(url, { size: 360 });
        img.style.width = '100%';
        img.style.height = 'auto';
        img.style.display = 'block';
        canvas.replaceWith(img);
      } catch {
        // ignore
      }
    };

    // Also fill the visible text URL if present
    try {
      const wrap = canvas.closest('.slide') || rootEl;
      const txt = wrap?.querySelector?.('[data-follow-url-text="1"]');
      if (txt) txt.textContent = url;
    } catch {}

    rerender();
    window.addEventListener('resize', rerender);
    cleanups.push(() => window.removeEventListener('resize', rerender));
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}


