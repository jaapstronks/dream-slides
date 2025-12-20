import { createQrDataUrl, renderQrToCanvas, withBackoff } from './poll.js';
import { mountLikertHill } from './likert.js';

function pollLinkForId(pollId) {
  const id = String(pollId || '').trim();
  if (!id) return '';
  try {
    return new URL(`/poll/${encodeURIComponent(id)}`, location.origin).href;
  } catch {
    return `/poll/${encodeURIComponent(id)}`;
  }
}

export function initLikertSlides(rootEl) {
  if (!rootEl?.querySelectorAll) return () => {};
  const cleanups = [];
  const slides = [];
  try {
    if (rootEl.matches?.('.slide-likert[data-poll-id]')) slides.push(rootEl);
  } catch {}
  slides.push(...Array.from(rootEl.querySelectorAll('.slide-likert[data-poll-id]')));

  for (const slideEl of slides) {
    if (slideEl.dataset.likertInit === '1') continue;
    slideEl.dataset.likertInit = '1';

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

    const hillEl = slideEl.querySelector('[data-likert-hill]');
    const optionCount = slideEl.querySelectorAll('.likert-option').length;
    const hill = hillEl ? mountLikertHill(hillEl, { optionCount }) : null;
    const totalEl = slideEl.querySelector('[data-poll-total]');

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
              hill?.update?.(data);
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


