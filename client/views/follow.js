import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import {
  activateVideoEmbeds,
  cleanupSlideRuntimes,
  mountSlideInto,
} from '../lib/slide-render.js';
import { normalizeLang } from '../lib/i18n.js';
import {
  addMyQuestionId,
  getMyQuestionIds,
  getOrCreateQaUserId,
  getQaName,
  hasUpvoted,
  markUpvoted,
  removeMyQuestionId,
  setQaName,
} from '../lib/questions.js';
import {
  applyCardsVisibility,
  applyChartVisibility,
  applyFragmentsVisibility,
  getStepMode,
} from './presenter/step.js';
import { loadThemeById } from '../lib/theme.js';
import { slideByIdOrIndex } from './follow/slides.js';
import { createFollowQaController } from './follow/qa.js';
import { createFollowSse } from './follow/sse.js';
import { renderFollowLangButtons } from './follow/lang.js';
import { COPY } from './follow/copy.js';

export async function renderFollow(root, presentationId) {
  const startUrl = new URL(location.href);
  let lang =
    normalizeLang(startUrl.searchParams.get('lang')) ||
    'nl';
  let meta = { dominantLang: null, availableLangs: [] };
  let copy = COPY[lang] || COPY.nl;

  document.documentElement.classList.add('is-follow');

  const shell = h('div', { class: 'follow-shell' });
  const topbar = h('div', { class: 'follow-topbar' });
  const title = h('div', {
    class: 'follow-title',
    text: copy.title,
  });
  const langWrap = h('div', { class: 'follow-lang' });
  const status = h('div', {
    class: 'follow-status',
    text: copy.connecting,
  });
  topbar.append(title, langWrap, status);

  const stageWrap = h('div', {
    class: 'follow-stage thumb',
  });

  const qaWrap = h('div', { class: 'follow-qa' });
  const qaHeader = h('div', {
    class: 'row spread',
    style: 'gap:10px; align-items:center;',
  });
  const qaTitle = h('div', {
    class: 'follow-qa-title',
    text: copy.qaTitle,
  });
  const qaActionsTop = h('div', {
    class: 'row',
    style: 'gap:10px; align-items:center;',
  });
  const qaHint = h('div', { class: 'help', text: '' });
  const qaNameBtn = h('button', {
    class: 'btn btn-secondary',
    text: '',
    style:
      'padding:6px 10px; border-radius:999px; font-size:13px; max-width: 44vw; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;',
  });
  qaActionsTop.append(qaNameBtn, qaHint);
  qaHeader.append(qaTitle, qaActionsTop);

  const qaInput = h('textarea', {
    class: 'form-input follow-qa-input',
    placeholder: copy.qaPlaceholder,
  });
  qaInput.addEventListener('keydown', (ev) => {
    // Submit on Enter (mobile-friendly). Keep Shift+Enter as a newline escape hatch.
    if (ev.key !== 'Enter') return;
    if (ev.shiftKey) return;
    // Avoid interfering with IME composition.
    if (ev.isComposing) return;
    ev.preventDefault();
    try {
      qaAskBtn.click();
    } catch {
      // ignore
    }
  });
  const qaAskBtn = h('button', {
    class: 'btn btn-primary',
    text: copy.qaAsk,
  });
  const qaForm = h('div', { class: 'follow-qa-form' }, [
    qaInput,
    qaAskBtn,
  ]);
  const qaList = h('div', { class: 'follow-qa-list' });
  // Put questions ABOVE the input (so your own question shows above the box after posting).
  qaWrap.append(qaHeader, qaList, qaForm);

  shell.append(topbar, stageWrap, qaWrap);
  root.append(shell);

  let detachThumb = () => {};
  detachThumb = attachThumbScale(stageWrap, {
    virtualWidth: 1600,
  });

  let pres = null;
  let theme = null;
  let sse = null;
  let lastSlideId = '';
  let lastSlideIndex = 0;
  let capabilities = null;
  let lastStepIdx = 0;
  let lastStepParagraphs = false;
  let stateRefreshTid = null;
  let translatingPollTid = null;
  let translatingPollBusy = false;
  let qa = null;

  const stopTranslatingPoll = () => {
    if (!translatingPollTid) return;
    try {
      clearInterval(translatingPollTid);
    } catch {}
    translatingPollTid = null;
    translatingPollBusy = false;
  };
  const ensureTranslatingPoll = () => {
    if (translatingPollTid) return;
    translatingPollTid = setInterval(async () => {
      if (translatingPollBusy) return;
      translatingPollBusy = true;
      try {
        const ok = await refreshPresentationIfLive();
        if (ok) renderSlide();
      } catch {
        // ignore
      } finally {
        translatingPollBusy = false;
      }
    }, 1500);
    translatingPollTid.unref?.();
  };

  const renderLangButtons = () => {
    const avail = Array.isArray(meta?.availableLangs) ? meta.availableLangs : [];
    renderFollowLangButtons({
      h,
      langWrap,
      currentLang: lang,
      availableLangs: avail,
      onSelect: async (code) => {
        lang = code;
        copy = COPY[lang] || COPY.nl;
        title.textContent = copy.title;
        qaTitle.textContent = copy.qaTitle;
        qaAskBtn.textContent = copy.qaAsk;
        qaInput.placeholder = copy.qaPlaceholder;
        qa?.syncQaNameBtn?.();
        qa?.renderQuestions?.();
        try {
          const u = new URL(location.href);
          u.searchParams.set('lang', lang);
          history.replaceState(null, '', u.toString());
        } catch {
          // ignore
        }
        pres = null;
        try {
          const ok = await refreshPresentationIfLive();
          if (ok) renderSlide();
        } catch {
          // ignore
        }
        renderLangButtons();
      },
    });
  };

  const renderSlide = () => {
    if (!pres) return;
    const { slide, idx } = slideByIdOrIndex(pres, {
      slideId: lastSlideId,
      slideIndex: lastSlideIndex,
    });
    if (slide) {
      const el = mountSlideInto(stageWrap, slide, { theme });

      // Apply presenter step state (if enabled) so follow-along matches "Tekst stap voor stap".
      try {
        if (!lastStepParagraphs) {
          applyFragmentsVisibility(
            el,
            Number.POSITIVE_INFINITY
          );
          applyCardsVisibility(
            el,
            Number.POSITIVE_INFINITY
          );
          applyChartVisibility(
            el,
            Number.POSITIVE_INFINITY
          );
        } else {
          const mode = getStepMode(el);
          if (!mode) {
            applyFragmentsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyCardsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
          } else if (mode === 'body') {
            applyCardsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyFragmentsVisibility(
              el,
              Math.max(0, Number(lastStepIdx || 0) || 0)
            );
          } else if (mode === 'cards') {
            applyFragmentsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyCardsVisibility(
              el,
              Math.max(0, Number(lastStepIdx || 0) || 0)
            );
          } else if (mode === 'chart') {
            applyFragmentsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyCardsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Math.max(0, Number(lastStepIdx || 0) || 0)
            );
          }
        }
      } catch {
        // ignore
      }
      // The follow-along view renders only the current slide, so it's safe to
      // enable autoplay when the slide becomes visible.
      activateVideoEmbeds(stageWrap);
    }
    status.textContent = `${idx + 1} / ${
      (pres.slides || []).length
    }`;
  };

  const applyCapabilities = (next) => {
    capabilities = next && typeof next === 'object' ? next : null;
    qa?.setCapabilities?.(capabilities);
  };

  const showMessage = (msg) => {
    cleanupSlideRuntimes(stageWrap);
    stageWrap.innerHTML = '';
    // Render a "muted slide" placeholder so the follow stage keeps the familiar 16:9 look.
    stageWrap.append(
      h('div', { class: 'slide follow-message-slide' }, [
        h('div', { class: 'slide-inner' }, [
          h('div', { class: 'follow-message-box', text: msg }),
        ]),
      ])
    );
  };

  const renderQuestions = () => qa?.renderQuestions?.();

  const refreshPresentationIfLive = async () => {
    const base = `/api/follow/${encodeURIComponent(
      presentationId
    )}/presentation`;
    const resp = await api(
      `${base}?lang=${encodeURIComponent(lang)}`
    );
    if (resp?.status !== 'live') {
      pres = null;
      if (resp?.status === 'not_started') {
        stopTranslatingPoll();
        status.textContent = '';
        showMessage(copy.notStarted);
      } else if (resp?.status === 'translating') {
        status.textContent = '';
        showMessage(copy.translating);
        ensureTranslatingPoll();
      } else {
        stopTranslatingPoll();
        status.textContent = '';
        showMessage(copy.ended);
      }
      return false;
    }
    pres = resp.presentation;
    theme = await loadThemeById(pres?.theme);
    meta = resp?.meta || meta;
    applyCapabilities(resp?.capabilities || null);
    stopTranslatingPoll();
    // Also sync current slide/step state (helps initial render before SSE connects).
    lastSlideId = String(
      resp?.slideId || lastSlideId || ''
    );
    lastSlideIndex =
      Number(resp?.slideIndex ?? lastSlideIndex) || 0;
    lastStepIdx = Math.max(
      0,
      Number(resp?.stepIdx || 0) || 0
    );
    lastStepParagraphs = !!resp?.stepParagraphs;
    renderLangButtons();
    return true;
  };

  const refreshStateIfLive = async () => {
    try {
      const resp = await api(
        `/api/follow/${encodeURIComponent(
          presentationId
        )}/state`
      );
      if (resp?.status !== 'live') {
        pres = null;
        applyCapabilities(resp?.capabilities || null);
        status.textContent = '';
        if (resp?.status === 'not_started') {
          stopTranslatingPoll();
          showMessage(copy.notStarted);
        } else if (resp?.status === 'translating') {
          showMessage(copy.translating);
          ensureTranslatingPoll();
        } else {
          stopTranslatingPoll();
          showMessage(copy.ended);
        }
        return false;
      }
      applyCapabilities(resp?.capabilities || null);
      lastSlideId = String(resp?.slideId || '');
      lastSlideIndex =
        Number(resp?.slideIndex ?? lastSlideIndex) || 0;
      lastStepIdx = Math.max(
        0,
        Number(resp?.stepIdx || 0) || 0
      );
      lastStepParagraphs = !!resp?.stepParagraphs;
      if (!pres) {
        const ok = await refreshPresentationIfLive();
        if (!ok) return false;
      }
      renderSlide();
      return true;
    } catch {
      return false;
    }
  };

  const refreshQuestionsIfLive = async () =>
    qa?.refreshQuestionsIfLive?.();

  // Initial load
  try {
    const ok = await refreshPresentationIfLive();
    if (ok) renderSlide();
  } catch {
    status.textContent = '';
    showMessage(copy.ended);
  }

  qa = createFollowQaController({
    h,
    api,
    presentationId,
    qaWrap,
    qaHint,
    qaNameBtn,
    qaInput,
    qaAskBtn,
    qaList,
    getLang: () => lang,
    getCopy: () => copy,
    onCapabilities: applyCapabilities,
    questionsApi: {
      addMyQuestionId,
      getMyQuestionIds,
      getQaName,
      hasUpvoted,
      markUpvoted,
      removeMyQuestionId,
      setQaName,
    },
  });

  // Initial questions (only meaningful when Q&A is enabled for the current slide/capabilities.)
  refreshQuestionsIfLive().catch(() => {});

  sse = createFollowSse({
    presentationId,
    getCopy: () => copy,
    statusEl: status,
    onStatusEvent: (data) => {
      if (data?.capabilities) applyCapabilities(data.capabilities);
      if (data?.status !== 'live') {
        pres = null;
        status.textContent = '';
        showMessage(
          data?.status === 'not_started'
            ? copy.notStarted
            : copy.ended
        );
      }
    },
    onStateEvent: async (data) => {
      lastSlideId = String(data?.slideId || '');
      lastSlideIndex = Number(data?.slideIndex || 0) || 0;
      lastStepIdx = Math.max(0, Number(data?.stepIdx || 0) || 0);
      lastStepParagraphs = !!data?.stepParagraphs;
      if (!pres) {
        const ok = await refreshPresentationIfLive();
        if (!ok) return;
      }
      renderSlide();
    },
  });
  sse.connect();

  // Start/stop Q&A subsystem based on capabilities.
  // (This also creates the polling safety-net only when Q&A is visible.)
  applyCapabilities(capabilities);

  // Safety net: periodically refresh presenter state so slide updates still work
  // even if SSE is blocked/wedged on some devices/browsers.
  stateRefreshTid = setInterval(() => {
    refreshStateIfLive().catch(() => {});
  }, 2500);
  stateRefreshTid.unref?.();

  return () => {
    document.documentElement.classList.remove('is-follow');
    cleanupSlideRuntimes(stageWrap);
    try {
      detachThumb();
    } catch {}
    detachThumb = () => {};
    sse?.destroy?.();
    sse = null;
    qa?.destroy?.();
    qa = null;
    if (stateRefreshTid) {
      try {
        clearInterval(stateRefreshTid);
      } catch {}
      stateRefreshTid = null;
    }
    stopTranslatingPoll();
  };
}
