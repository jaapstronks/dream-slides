import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import {
  activateVideoEmbeds,
  renderSlideElement,
} from '../lib/slide-render.js';
import { normalizeLang } from '../lib/i18n.js';

const COPY = {
  nl: {
    title: 'Live meekijken',
    notStarted: 'De presentatie is nog niet gestart.',
    ended: 'De presentatie is niet actief (meer).',
    translating:
      'Bezig met vertalen… (ververs om te controleren of het klaar is)',
    connecting: 'Verbinden…',
  },
  'en-GB': {
    title: 'Live follow-along',
    notStarted: 'The presentation hasn’t started yet.',
    ended: 'The presentation is not active (anymore).',
    translating: 'Translating… (refresh to check if done)',
    connecting: 'Connecting…',
  },
};

function slideByIdOrIndex(
  pres,
  { slideId, slideIndex } = {}
) {
  const slides = Array.isArray(pres?.slides)
    ? pres.slides
    : [];
  const sid = String(slideId || '').trim();
  if (sid) {
    const idx = slides.findIndex((s) => s?.id === sid);
    if (idx >= 0) return { slide: slides[idx], idx };
  }
  const i = Math.max(
    0,
    Math.min(
      slides.length - 1,
      Number(slideIndex || 0) || 0
    )
  );
  return { slide: slides[i] || null, idx: i };
}

export async function renderFollow(root, presentationId) {
  const startUrl = new URL(location.href);
  const lang =
    normalizeLang(startUrl.searchParams.get('lang')) ||
    'nl';
  const copy = COPY[lang] || COPY.nl;

  document.documentElement.classList.add('is-follow');

  const shell = h('div', { class: 'follow-shell' });
  const topbar = h('div', { class: 'follow-topbar' });
  const title = h('div', {
    class: 'follow-title',
    text: copy.title,
  });
  const status = h('div', {
    class: 'follow-status',
    text: copy.connecting,
  });
  topbar.append(title, status);

  const stageWrap = h('div', {
    class: 'follow-stage thumb',
  });
  shell.append(topbar, stageWrap);
  root.append(shell);

  let detachThumb = () => {};
  detachThumb = attachThumbScale(stageWrap, {
    virtualWidth: 1600,
  });

  let pres = null;
  let es = null;
  let lastSlideId = '';
  let lastSlideIndex = 0;

  const renderSlide = () => {
    stageWrap.innerHTML = '';
    if (!pres) return;
    const { slide, idx } = slideByIdOrIndex(pres, {
      slideId: lastSlideId,
      slideIndex: lastSlideIndex,
    });
    if (slide) {
      stageWrap.append(renderSlideElement(slide));
      // The follow-along view renders only the current slide, so it's safe to
      // enable autoplay when the slide becomes visible.
      activateVideoEmbeds(stageWrap);
    }
    status.textContent = `${idx + 1} / ${
      (pres.slides || []).length
    }`;
  };

  const showMessage = (msg) => {
    stageWrap.innerHTML = '';
    stageWrap.append(
      h('div', {
        class: 'help',
        style:
          'padding:16px; border-radius:14px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.18);',
        text: msg,
      })
    );
  };

  const refreshPresentationIfLive = async () => {
    const resp = await api(
      `/api/follow/${encodeURIComponent(
        presentationId
      )}/presentation?lang=${encodeURIComponent(lang)}`
    );
    if (resp?.status !== 'live') {
      pres = null;
      if (resp?.status === 'not_started') {
        status.textContent = '';
        showMessage(copy.notStarted);
      } else if (resp?.status === 'translating') {
        status.textContent = '';
        showMessage(copy.translating);
      } else {
        status.textContent = '';
        showMessage(copy.ended);
      }
      return false;
    }
    pres = resp.presentation;
    return true;
  };

  // Initial load
  try {
    const ok = await refreshPresentationIfLive();
    if (ok) renderSlide();
  } catch {
    status.textContent = '';
    showMessage(copy.ended);
  }

  const connect = () => {
    if (es) return;
    es = new EventSource(
      `/api/follow/${encodeURIComponent(
        presentationId
      )}/events`
    );
    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data?.status !== 'live') {
          pres = null;
          status.textContent = '';
          showMessage(
            data?.status === 'not_started'
              ? copy.notStarted
              : copy.ended
          );
        }
      } catch {
        // ignore
      }
    });
    es.addEventListener('state', async (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        lastSlideId = String(data?.slideId || '');
        lastSlideIndex = Number(data?.slideIndex || 0) || 0;
        if (!pres) {
          const ok = await refreshPresentationIfLive();
          if (!ok) return;
        }
        renderSlide();
      } catch {
        // ignore
      }
    });
    es.addEventListener('close', () => {
      try {
        es?.close?.();
      } catch {}
      es = null;
    });
    es.addEventListener('error', () => {
      // Browser auto-reconnects; keep a friendly status.
      status.textContent = copy.connecting;
    });
  };

  connect();

  return () => {
    document.documentElement.classList.remove('is-follow');
    try {
      detachThumb();
    } catch {}
    detachThumb = () => {};
    if (es) {
      try {
        es.close();
      } catch {}
      es = null;
    }
  };
}
