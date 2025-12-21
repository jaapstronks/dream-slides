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
import { createUiModeSwitcher } from './ui-mode-switcher.js';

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
  const uiMode = createUiModeSwitcher({ h, className: 'notes-ui-mode' });
  const refollowBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Re-follow',
    hidden: true,
  });
  topbar.append(
    h('div', { class: 'row' }, [
      title,
    ]),
    h('div', { class: 'row' }, [
      uiMode.el,
      refollowBtn,
    ])
  );

  const presenterHint = h('div', {
    class: 'notes-hint',
    hidden: true,
  });

  const previewControls = h('div', {
    class: 'notes-preview-controls',
  });
  const previewPrevBtn = h('button', {
    class: 'btn btn-secondary notes-preview-prev',
    text: '◀︎ Preview',
    title: 'Vorige slide (alleen lokaal)',
  });
  const previewNextBtn = h('button', {
    class: 'btn btn-secondary notes-preview-next',
    text: 'Preview ▶︎',
    title: 'Volgende slide (alleen lokaal)',
  });
  const previewMeta = h('div', {
    class: 'help notes-preview-meta',
    text: '',
  });
  previewControls.append(
    previewPrevBtn,
    previewMeta,
    previewNextBtn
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

  const qaWrap = h('div', { class: 'notes-panel notes-qa-panel' });
  const qaTitle = h('div', { class: 'notes-panel-title', text: 'Q&A' });
  const qaBody = h('div', { class: 'stack' });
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

  let follow = true;
  let presenterSlideIndex =
    Number(sess.slideIndex || 0) || 0;
  let viewSlideIndex = presenterSlideIndex;
  let controlEnabled = !!sess.controlEnabled;

  const flashHint = (msg) => {
    if (!msg) return;
    presenterHint.textContent = String(msg);
    presenterHint.hidden = false;
    setTimeout(() => {
      if (!follow)
        presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
      else presenterHint.hidden = true;
    }, 2400);
  };

  const setFollow = (v) => {
    follow = !!v;
    presenterHint.hidden = follow;
    refollowBtn.hidden = follow;
  };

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
      presenterHint.hidden = false;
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
    hidden: !controlEnabled,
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
    class: 'form-input notes-goto-input',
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
    h('div', { class: 'row' }, [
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
        presenterHint.hidden = false;
      }
    },
    onControlEnabled: (data) => {
      controlEnabled = !!data?.controlEnabled;
      controls.hidden = !controlEnabled;
    },
    onDeckUpdated: () => {
      refreshPresentation().catch(() => {});
    },
    onStatus: ({ kind }) => {
      if (kind === 'error' && !follow) {
        presenterHint.textContent = 'Verbinding verbroken (herstellen…)';
        presenterHint.hidden = false;
      }
    },
  });
  sse.start();

  setFollow(true);
  render();

  return () => {
    sse.stop();
    try {
      uiMode.detach?.();
    } catch {}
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


