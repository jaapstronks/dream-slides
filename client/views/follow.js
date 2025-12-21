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
import { createFollowInteractionController } from './follow/interactions.js';
import { COPY } from './follow/copy.js';
import { createUiModeSwitcher } from './ui-mode-switcher.js';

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
  const actions = h('div', { class: 'follow-actions' });
  const uiMode = createUiModeSwitcher({ h, className: 'follow-ui-mode' });
  const status = h('div', {
    class: 'follow-status',
    text: copy.connecting,
  });
  actions.append(langWrap, uiMode.el);
  topbar.append(title, actions, status);

  const stageWrap = h('div', {
    class: 'follow-stage',
  });
  const slideWrap = h('div', { class: 'follow-slide thumb' });
  const interactionWrap = h('div', {
    class: 'follow-interaction',
    style: 'display:none;',
  });
  stageWrap.append(slideWrap, interactionWrap);

  const qaWrap = h('div', { class: 'follow-qa' });
  const qaHeader = h('div', {
    class: 'row spread',
  });
  const qaTitle = h('div', {
    class: 'follow-qa-title',
    text: copy.qaTitle,
  });
  const qaActionsTop = h('div', {
    class: 'row',
  });
  const qaHint = h('div', { class: 'help', text: '' });
  const qaNameBtn = h('button', {
    class: 'btn btn-secondary follow-qa-name-btn',
    text: '',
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
  detachThumb = attachThumbScale(slideWrap, {
    virtualWidth: 1600,
  });

  let pres = null;
  let theme = null;
  let sse = null;
  let lastSlideId = '';
  let lastSlideIndex = 0;
  let lastSlideType = '';
  let capabilities = null;
  let lastStepIdx = 0;
  let lastStepParagraphs = false;
  let stateRefreshTid = null;
  let translatingPollTid = null;
  let translatingPollBusy = false;
  let qa = null;
  let interactions = null;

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

    // Always show a stable "slide counter" in the top-right, even when the slide
    // itself is replaced by an interaction UI.
    status.textContent = `${idx + 1} / ${(pres.slides || []).length}`;

    // When a dominant interaction is active, hide the slide and show the interaction UI.
    if (capabilities?.interaction) {
      slideWrap.style.display = 'none';
      interactionWrap.style.display = '';
      return;
    }
    slideWrap.style.display = '';
    interactionWrap.style.display = 'none';

    if (slide) {
      const el = mountSlideInto(slideWrap, slide, {
        mode: 'follow',
        theme,
      });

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
      activateVideoEmbeds(slideWrap);
    }
  };

  const applyCapabilities = (next) => {
    capabilities = next && typeof next === 'object' ? next : null;
    qa?.setCapabilities?.(capabilities);
    interactions?.setCapabilities?.(capabilities);
    // Ensure stage mode is consistent immediately.
    interactionWrap.style.display = capabilities?.interaction ? '' : 'none';
    slideWrap.style.display = capabilities?.interaction ? 'none' : '';
  };

  const showMessage = (msg) => {
    cleanupSlideRuntimes(slideWrap);
    slideWrap.innerHTML = '';
    interactionWrap.style.display = 'none';
    slideWrap.style.display = '';
    // Render a "muted slide" placeholder so the follow stage keeps the familiar 16:9 look.
    slideWrap.append(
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
    lastSlideType = String(resp?.slideType || lastSlideType || '');
    lastSlideIndex =
      Number(resp?.slideIndex ?? lastSlideIndex) || 0;
    lastStepIdx = Math.max(
      0,
      Number(resp?.stepIdx || 0) || 0
    );
    lastStepParagraphs = !!resp?.stepParagraphs;
    interactions?.setSlideContext?.({
      slideId: lastSlideId,
      slideType: lastSlideType,
    });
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
      lastSlideType = String(resp?.slideType || lastSlideType || '');
      lastSlideIndex =
        Number(resp?.slideIndex ?? lastSlideIndex) || 0;
      lastStepIdx = Math.max(
        0,
        Number(resp?.stepIdx || 0) || 0
      );
      lastStepParagraphs = !!resp?.stepParagraphs;
      interactions?.setSlideContext?.({
        slideId: lastSlideId,
        slideType: lastSlideType,
      });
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

  interactions = createFollowInteractionController({
    h,
    api,
    presentationId,
    mountEl: interactionWrap,
    getLang: () => lang,
    getCopy: () => copy,
    onCapabilities: applyCapabilities,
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
      lastSlideType = String(data?.slideType || '');
      lastStepIdx = Math.max(0, Number(data?.stepIdx || 0) || 0);
      lastStepParagraphs = !!data?.stepParagraphs;
      // Keep the status indicator useful even while the interaction UI is active.
      // (renderSlide() early-returns in interaction mode.)
      if (pres?.slides?.length)
        status.textContent = `${lastSlideIndex + 1} / ${pres.slides.length}`;
      interactions?.setSlideContext?.({
        slideId: lastSlideId,
        slideType: lastSlideType,
      });
      if (!pres) {
        const ok = await refreshPresentationIfLive();
        if (!ok) return;
      }
      renderSlide();
    },
    onInteractionStateEvent: (data) => {
      interactions?.onInteractionStateEvent?.(data);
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
    try {
      uiMode.detach?.();
    } catch {}
    cleanupSlideRuntimes(slideWrap);
    try {
      detachThumb();
    } catch {}
    detachThumb = () => {};
    sse?.destroy?.();
    sse = null;
    qa?.destroy?.();
    qa = null;
    interactions?.destroy?.();
    interactions = null;
    if (stateRefreshTid) {
      try {
        clearInterval(stateRefreshTid);
      } catch {}
      stateRefreshTid = null;
    }
    stopTranslatingPoll();
  };
}
