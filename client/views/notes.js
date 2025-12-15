import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import { renderSlideElement } from '../lib/slide-render.js';
import { markdownToSafeHtml } from '../../shared/markdown.js';

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function normalizeNotes(s) {
  if (s == null) return '';
  if (typeof s === 'string') return s;
  return String(s);
}

function normalizePresentation(pres) {
  const slides = Array.isArray(pres?.slides) ? pres.slides : [];
  for (const s of slides) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }
  return pres;
}

function withBackoff(connectFn, { onStatus } = {}) {
  let stopped = false;
  let attempt = 0;
  let currentCleanup = null;

  const stop = () => {
    stopped = true;
    attempt = 0;
    if (typeof currentCleanup === 'function') {
      try {
        currentCleanup();
      } catch {}
    }
    currentCleanup = null;
  };

  const start = () => {
    const run = () => {
      if (stopped) return;
      const delay = Math.min(
        30_000,
        600 * 2 ** attempt
      );
      if (attempt > 0)
        setTimeout(() => {
          if (!stopped) runNow();
        }, delay);
      else runNow();
    };
    const runNow = () => {
      if (stopped) return;
      attempt += 1;
      onStatus?.({ kind: 'connecting', attempt });
      try {
        currentCleanup = connectFn({
          onOpen: () => {
            attempt = 0;
            onStatus?.({ kind: 'open' });
          },
          onError: () => {
            onStatus?.({ kind: 'error' });
            if (typeof currentCleanup === 'function') {
              try {
                currentCleanup();
              } catch {}
            }
            currentCleanup = null;
            if (!stopped) run();
          },
        });
      } catch {
        onStatus?.({ kind: 'error' });
        if (!stopped) run();
      }
    };
    run();
  };

  return { start, stop };
}

export async function renderNotes(
  root,
  sessionId,
  { nav } = {}
) {
  const shell = h('div', { class: 'notes-shell' });
  const topbar = h('div', { class: 'notes-topbar' });
  const title = h('div', {
    class: 'notes-title',
    text: 'Speaker notes',
  });
  const status = h('div', {
    class: 'pill',
    text: 'Verbinden…',
  });
  const refollowBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Re-follow',
    style: 'display:none',
  });
  const logoutBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Terug',
    onclick: () => {
      if (typeof nav === 'function') nav('/app');
      else location.href = '/app';
    },
  });
  topbar.append(
    h('div', { class: 'row', style: 'gap:10px' }, [
      title,
      status,
    ]),
    h('div', { class: 'row', style: 'gap:10px' }, [
      refollowBtn,
      logoutBtn,
    ])
  );

  const presenterHint = h('div', {
    class: 'notes-hint',
    style: 'display:none',
  });

  const previewWrap = h('div', {
    class: 'notes-preview thumb',
  });
  const notesWrap = h('div', { class: 'notes-panel' });
  const notesTitle = h('div', {
    class: 'notes-panel-title',
    text: 'Notes',
  });
  const notesBody = h('div', {
    class: 'notes-body',
  });
  notesWrap.append(notesTitle, notesBody);

  shell.append(topbar, presenterHint, previewWrap, notesWrap);
  root.append(shell);

  let detachThumb = () => {};
  detachThumb = attachThumbScale(previewWrap, {
    virtualWidth: 1600,
  });

  const sess = await api(
    `/api/present-sessions/${sessionId}/state`
  );
  const pres = normalizePresentation(
    await api(`/api/presentations/${sess.presentationId}`)
  );

  title.textContent = pres.title || 'Speaker notes';

  let follow = true;
  let presenterSlideIndex =
    Number(sess.slideIndex || 0) || 0;
  let viewSlideIndex = presenterSlideIndex;
  let controlEnabled = !!sess.controlEnabled;

  const setFollow = (v) => {
    follow = !!v;
    presenterHint.style.display = follow ? 'none' : '';
    refollowBtn.style.display = follow ? 'none' : '';
    status.classList.toggle('danger', !follow);
    status.textContent = follow ? 'Volgen' : 'Losgekoppeld';
  };

  const render = () => {
    const slides = Array.isArray(pres?.slides) ? pres.slides : [];
    const idx = clamp(
      viewSlideIndex,
      0,
      Math.max(0, slides.length - 1)
    );
    viewSlideIndex = idx;
    const slide = slides[idx];

    previewWrap.innerHTML = '';
    if (slide) previewWrap.append(renderSlideElement(slide));

    const notes = normalizeNotes(slide?.notes || '');
    const html = notes.trim()
      ? markdownToSafeHtml(notes)
      : '<p class="help">Geen notes voor deze slide.</p>';
    notesBody.innerHTML = html;

    notesTitle.textContent = `Notes · Slide ${idx + 1} / ${slides.length}`;

    if (!follow) {
      presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
      presenterHint.style.display = '';
    }
  };

  const localGo = (nextIdx, { detach } = {}) => {
    if (detach) setFollow(false);
    viewSlideIndex = nextIdx;
    render();
  };

  refollowBtn.onclick = () => {
    viewSlideIndex = presenterSlideIndex;
    setFollow(true);
    render();
  };

  const controls = h('div', {
    class: 'notes-controls',
    style: controlEnabled ? '' : 'display:none',
  });
  const prevBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Prev',
  });
  const nextBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Next',
  });
  const gotoInput = h('input', {
    class: 'form-input',
    style: 'width:110px',
    placeholder: 'Slide #',
    inputmode: 'numeric',
  });
  const gotoBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Go',
  });

  const sendControl = async (body) => {
    await api(`/api/present-sessions/${sessionId}/control`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  };

  prevBtn.onclick = async () => {
    try {
      await sendControl({ action: 'prev' });
    } catch (e) {
      status.textContent = String(e?.message || e);
      status.classList.add('danger');
    }
  };
  nextBtn.onclick = async () => {
    try {
      await sendControl({ action: 'next' });
    } catch (e) {
      status.textContent = String(e?.message || e);
      status.classList.add('danger');
    }
  };
  gotoBtn.onclick = async () => {
    const n = Number(String(gotoInput.value || '').trim());
    if (!Number.isFinite(n) || n < 1) return;
    try {
      await sendControl({ action: 'goto', slideIndex: n - 1 });
    } catch (e) {
      status.textContent = String(e?.message || e);
      status.classList.add('danger');
    }
  };
  controls.append(
    h('div', { class: 'help', text: 'Remote control' }),
    h('div', { class: 'row', style: 'gap:10px' }, [
      prevBtn,
      nextBtn,
      gotoInput,
      gotoBtn,
    ])
  );
  notesWrap.prepend(controls);

  // Swipe navigation (local browse only; does not control desktop)
  let touchStartX = 0;
  let touchStartY = 0;
  const onTouchStart = (e) => {
    const t = e.touches?.[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  };
  const onTouchEnd = (e) => {
    const t = e.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) < 60) return;
    if (Math.abs(dy) > 80) return;
    if (dx < 0) localGo(viewSlideIndex + 1, { detach: true });
    else localGo(viewSlideIndex - 1, { detach: true });
  };
  shell.addEventListener('touchstart', onTouchStart, {
    passive: true,
  });
  shell.addEventListener('touchend', onTouchEnd, {
    passive: true,
  });

  // SSE: follow presenter state + reflect controlEnabled
  let es = null;
  const connector = withBackoff(
    ({ onOpen, onError }) => {
      es = new EventSource(
        `/api/present-sessions/${sessionId}/events`
      );
      es.addEventListener('open', () => onOpen?.());
      es.addEventListener('error', () => onError?.());
      es.addEventListener('state', (ev) => {
        try {
          const data = JSON.parse(ev.data || '{}');
          presenterSlideIndex =
            Number(data?.slideIndex || 0) || 0;
          if (follow) {
            viewSlideIndex = presenterSlideIndex;
            render();
          } else {
            presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
            presenterHint.style.display = '';
          }
        } catch {
          // ignore
        }
      });
      es.addEventListener('controlEnabled', (ev) => {
        try {
          const data = JSON.parse(ev.data || '{}');
          controlEnabled = !!data?.controlEnabled;
          controls.style.display = controlEnabled ? '' : 'none';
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
    {
      onStatus: ({ kind }) => {
        if (kind === 'connecting') {
          status.textContent = follow ? 'Verbinden…' : 'Losgekoppeld';
          status.classList.remove('danger');
        }
        if (kind === 'open') {
          status.textContent = follow ? 'Volgen' : 'Losgekoppeld';
          status.classList.toggle('danger', !follow);
        }
        if (kind === 'error') {
          status.textContent = 'Verbinding verbroken (herstellen…)';
          status.classList.add('danger');
        }
      },
    }
  );
  connector.start();

  setFollow(true);
  render();

  return () => {
    connector.stop();
    try {
      detachThumb();
    } catch {}
    shell.removeEventListener('touchstart', onTouchStart);
    shell.removeEventListener('touchend', onTouchEnd);
  };
}


