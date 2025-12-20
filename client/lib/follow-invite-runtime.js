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

export function initFollowInviteSlides(
  rootEl,
  { enableResize = true, interactive = true } = {}
) {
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

    const cardEl = canvas.closest?.('div') || canvas.parentElement || rootEl;

    // Fill any link UI inside the same card (open/copy).
    try {
      const link = cardEl?.querySelector?.('[data-follow-url-link="1"]');
      if (link) {
        link.textContent = url;
        link.setAttribute('href', url);
      }
      const copyBtn = cardEl?.querySelector?.('[data-follow-copy-btn="1"]');
      if (interactive && copyBtn && copyBtn.dataset.followCopyInit !== '1') {
        copyBtn.dataset.followCopyInit = '1';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(url);
            copyBtn.textContent = 'Copied';
            setTimeout(() => {
              copyBtn.textContent = 'Copy';
            }, 1100);
          } catch {
            // Fallback for restricted clipboard contexts.
            try {
              window.prompt('Copy link:', url);
            } catch {
              // ignore
            }
          }
        });
      }
    } catch {
      // ignore
    }

    const rerender = () => {
      try {
        // Ensure the canvas never visually exceeds its card width.
        try {
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';
        } catch {}

        const cardW =
          Number(canvas?.parentElement?.clientWidth || 0) ||
          Number(canvas?.getBoundingClientRect?.().width || 0) ||
          0;
        const maxPx = Math.min(
          560,
          Math.max(160, Math.floor((cardW || window.innerWidth) - 28))
        );
        const ok = renderQrToCanvas(canvas, url, {
          maxPx,
        });
        if (ok) return;
        // Fallback: canvas rendering can fail in some contexts; use data URL image.
        const img = document.createElement('img');
        img.alt = 'QR code';
        img.src = createQrDataUrl(url, { size: Math.min(420, Math.max(220, maxPx)) });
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
      const local =
        canvas?.parentElement?.querySelector?.('[data-follow-url-text="1"]') ||
        null;
      const txt = local || wrap?.querySelector?.('[data-follow-url-text="1"]');
      if (txt) txt.textContent = url;
    } catch {}

    rerender();
    if (enableResize) {
      window.addEventListener('resize', rerender);
      cleanups.push(() => window.removeEventListener('resize', rerender));
    }
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}


