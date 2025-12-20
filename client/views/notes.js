import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import {
  cleanupSlideRuntimes,
  mountSlideInto,
} from '../lib/slide-render.js';
import { markdownToSafeHtml } from '../../shared/markdown.js';
import { normalizeLang } from '../lib/i18n.js';
import { loadThemeById } from '../lib/theme.js';
import { clamp, normalizeNotes, normalizePresentation } from './notes/utils.js';
import { createNotesQaController } from './notes/qa.js';
import { createNotesSessionSse } from './notes/session-sse.js';
import { attachSwipeNavigation } from './notes/touch-nav.js';

export async function renderNotes(
  root,
  sessionId,
  { nav, user } = {}
) {
  // Lock page to avoid sideways scroll on mobile.
  document.documentElement.classList.add('is-notes');

  const shell = h('div', { class: 'notes-shell' });
  const topbar = h('div', { class: 'notes-topbar' });
  const title = h('div', {
    class: 'notes-title',
    text: 'Speaker notes',
  });
  const refollowBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Re-follow',
    style: 'display:none',
  });
  topbar.append(
    h('div', { class: 'row', style: 'gap:10px' }, [
      title,
    ]),
    h('div', { class: 'row', style: 'gap:10px' }, [
      refollowBtn,
    ])
  );

  const presenterHint = h('div', {
    class: 'notes-hint',
    style: 'display:none',
  });

  const previewControls = h('div', {
    class: 'notes-preview-controls',
  });
  const previewPrevBtn = h('button', {
    class: 'btn btn-secondary',
    text: '◀︎ Preview',
    title: 'Vorige slide (alleen lokaal)',
  });
  const previewNextBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Preview ▶︎',
    title: 'Volgende slide (alleen lokaal)',
  });
  const previewMeta = h('div', {
    class: 'help',
    style: 'min-width:0',
    text: '',
  });
  previewControls.append(
    previewPrevBtn,
    previewNextBtn,
    previewMeta
  );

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

  const qaWrap = h('div', { class: 'notes-panel', style: 'margin-top: 12px;' });
  const qaTitle = h('div', { class: 'notes-panel-title', text: 'Q&A' });
  const qaBody = h('div', { class: 'stack', style: 'gap:10px;' });
  qaWrap.append(qaTitle, qaBody);

  shell.append(
    topbar,
    presenterHint,
    previewControls,
    previewWrap,
    notesWrap,
    qaWrap
  );
  root.append(shell);

  let detachThumb = () => {};
  detachThumb = attachThumbScale(previewWrap, {
    virtualWidth: 1600,
  });

  const sess = await api(
    `/api/present-sessions/${sessionId}/state`
  );
  let pres = normalizePresentation(
    await api(`/api/presentations/${sess.presentationId}`)
  );
  let theme = await loadThemeById(pres?.theme);

  title.textContent = pres.title || 'Speaker notes';

  // --- Q&A (optional) ---
  const uiLang =
    normalizeLang(pres?.i18n?.active) ||
    normalizeLang(pres?.i18n?.dominant) ||
    'nl';
  const qaCtl = createNotesQaController({
    api,
    h,
    qaWrap,
    qaBody,
    getPresentationId: () => pres?.id || '',
    getPresenterSlideIndex: () => presenterSlideIndex,
    getUiLang: () => uiLang,
    user,
    flashHint,
  });
  qaCtl.refresh().catch(() => {});
  qaCtl.connect();

  const refreshPresentation = async () => {
    pres = normalizePresentation(
      await api(`/api/presentations/${sess.presentationId}`)
    );
    theme = await loadThemeById(pres?.theme);
    title.textContent = pres.title || 'Speaker notes';
    render();
  };

  let follow = true;
  let presenterSlideIndex =
    Number(sess.slideIndex || 0) || 0;
  let viewSlideIndex = presenterSlideIndex;
  let controlEnabled = !!sess.controlEnabled;

  const flashHint = (msg) => {
    if (!msg) return;
    presenterHint.textContent = String(msg);
    presenterHint.style.display = '';
    setTimeout(() => {
      if (!follow)
        presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
      else presenterHint.style.display = 'none';
    }, 2400);
  };

  const setFollow = (v) => {
    follow = !!v;
    presenterHint.style.display = follow ? 'none' : '';
    refollowBtn.style.display = follow ? 'none' : '';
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

    mountSlideInto(previewWrap, slide, { theme });

    const notes = normalizeNotes(slide?.notes || '');
    const html = notes.trim()
      ? markdownToSafeHtml(notes)
      : '<p class="help">Geen notes voor deze slide.</p>';
    notesBody.innerHTML = html;

    notesTitle.textContent = `Notes · Slide ${idx + 1} / ${slides.length}`;
    previewMeta.textContent = `Slide ${idx + 1} / ${slides.length}`;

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

  previewPrevBtn.onclick = () =>
    localGo(viewSlideIndex - 1, { detach: true });
  previewNextBtn.onclick = () =>
    localGo(viewSlideIndex + 1, { detach: true });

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
      flashHint(e?.message || e);
    }
  };
  nextBtn.onclick = async () => {
    try {
      await sendControl({ action: 'next' });
    } catch (e) {
      flashHint(e?.message || e);
    }
  };
  gotoBtn.onclick = async () => {
    const n = Number(String(gotoInput.value || '').trim());
    if (!Number.isFinite(n) || n < 1) return;
    try {
      await sendControl({ action: 'goto', slideIndex: n - 1 });
    } catch (e) {
      flashHint(e?.message || e);
    }
  };
  controls.append(
    h('div', { class: 'help', text: 'Afstandsbediening' }),
    h('div', { class: 'row', style: 'gap:10px' }, [
      prevBtn,
      nextBtn,
      gotoInput,
      gotoBtn,
    ])
  );
  notesWrap.prepend(controls);

  // Swipe navigation (local browse only; does not control desktop)
  const detachSwipe = attachSwipeNavigation(shell, {
    onPrev: () => localGo(viewSlideIndex - 1, { detach: true }),
    onNext: () => localGo(viewSlideIndex + 1, { detach: true }),
  });

  // SSE: follow presenter state + reflect controlEnabled
  const sse = createNotesSessionSse({
    sessionId,
    onState: (data) => {
      presenterSlideIndex = Number(data?.slideIndex || 0) || 0;
      if (follow) {
        viewSlideIndex = presenterSlideIndex;
        render();
      } else {
        presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
        presenterHint.style.display = '';
      }
    },
    onControlEnabled: (data) => {
      controlEnabled = !!data?.controlEnabled;
      controls.style.display = controlEnabled ? '' : 'none';
    },
    onDeckUpdated: () => {
      refreshPresentation().catch(() => {});
    },
    onStatus: ({ kind }) => {
      if (kind === 'error' && !follow) {
        presenterHint.textContent = 'Verbinding verbroken (herstellen…)';
        presenterHint.style.display = '';
      }
    },
  });
  sse.start();

  setFollow(true);
  render();

  return () => {
    sse.stop();
    cleanupSlideRuntimes(previewWrap);
    try {
      detachThumb();
    } catch {}
    document.documentElement.classList.remove('is-notes');
    try {
      detachSwipe?.();
    } catch {}
    qaCtl.destroy();
  };
}


