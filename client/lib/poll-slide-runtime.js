import { createQrDataUrl, mountPollBars, renderQrToCanvas, withBackoff } from './poll.js';

function letterLabelsForCount(n) {
  const all = ['A', 'B', 'C', 'D'];
  return all.slice(0, Math.max(0, Math.min(4, Number(n || 0) || 0)));
}

function pollLinkForId(pollId) {
  const id = String(pollId || '').trim();
  if (!id) return '';
  try {
    return new URL(`/poll/${encodeURIComponent(id)}`, location.origin).href;
  } catch {
    return `/poll/${encodeURIComponent(id)}`;
  }
}

export function initPollSlides(rootEl) {
  if (!rootEl?.querySelectorAll) return () => {};
  const cleanups = [];
  const slides = [];
  try {
    if (rootEl.matches?.('.slide-poll[data-poll-id]')) slides.push(rootEl);
  } catch {}
  slides.push(...Array.from(rootEl.querySelectorAll('.slide-poll[data-poll-id]')));
  for (const slideEl of slides) {
    if (slideEl.dataset.pollInit === '1') continue;
    slideEl.dataset.pollInit = '1';

    const pollId = String(slideEl.dataset.pollId || '').trim();
    if (!pollId) continue;

    const link = pollLinkForId(pollId);
    const linkEl = slideEl.querySelector('[data-poll-url]');
    if (linkEl && link) linkEl.setAttribute('href', link);

    const qrCanvas = slideEl.querySelector('[data-poll-qr]');
    const rerenderQr = () => {
      try {
        if (!qrCanvas || !link) return;
        const ok = renderQrToCanvas(qrCanvas, link, { maxPx: 380 });
        if (ok) return;

        // Fallback: canvas can fail in some browser contexts; use a data URL image.
        const img = document.createElement('img');
        img.className = qrCanvas.className || 'poll-qr';
        img.alt = 'QR code';
        img.src = createQrDataUrl(link, { size: 320 });
        img.setAttribute('data-poll-qr-img', '1');
        qrCanvas.replaceWith(img);
      } catch {
        // ignore
      }
    };
    rerenderQr();

    const barsEl = slideEl.querySelector('[data-poll-bars]');
    const optionCount = slideEl.querySelectorAll('[data-poll-option]').length;
    const bars = barsEl
      ? mountPollBars(barsEl, { options: letterLabelsForCount(optionCount) })
      : null;
    const totalEl = slideEl.querySelector('[data-poll-total]');

    // Connect only when the slide is active in the presenter (prevents N open SSE streams).
    const section = slideEl.closest('section.deck-slide');
    let active = false;
    let connector = null;

    const startStream = () => {
      if (connector) return;
      connector = withBackoff(
        ({ onOpen, onError }) => {
          let es = new EventSource(`/api/polls/${encodeURIComponent(pollId)}/events`);
          es.addEventListener('open', () => onOpen?.());
          es.addEventListener('error', () => onError?.());
          es.addEventListener('results', (ev) => {
            try {
              const data = JSON.parse(ev.data || '{}');
              bars?.update?.(data);
              if (totalEl && data?.total != null)
                totalEl.textContent = `Totaal: ${Number(data.total) || 0}`;
            } catch {
              // ignore
            }
          });
          es.addEventListener('close', () => onError?.());
          return () => {
            try {
              es?.close?.();
            } catch {}
            es = null;
          };
        },
        {}
      );
      connector.start();
    };

    const stopStream = () => {
      if (!connector) return;
      try {
        connector.stop();
      } catch {}
      connector = null;
    };

    const setActive = (next) => {
      const on = !!next;
      if (active === on) return;
      active = on;
      if (active) startStream();
      else stopStream();
    };

    if (!section) {
      // Editor preview or any standalone usage: just connect.
      setActive(true);
      cleanups.push(() => stopStream());
      continue;
    }

    const applyFromDom = () => setActive(section.classList.contains('is-active'));
    applyFromDom();
    const mo = new MutationObserver(() => applyFromDom());
    mo.observe(section, { attributes: true, attributeFilter: ['class'] });
    cleanups.push(() => {
      try {
        mo.disconnect();
      } catch {}
      stopStream();
    });
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}


