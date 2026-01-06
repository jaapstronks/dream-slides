import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import {
  activateVideoEmbeds,
  cleanupSlideRuntimes,
  pauseVideoEmbeds,
  renderSlideElement,
} from '../lib/slide-render.js';
import { createPresenterAnimator } from './presenter/animations.js';
import {
  applyCardsVisibility,
  applyChartVisibility,
  applyFragmentsVisibility,
  applyImageZoomStep,
  collectCardsForSlide,
  collectChartFragmentsForSlide,
  collectFragmentsForSlide,
  collectImageZoomSteps,
  getStepMode,
} from './presenter/step.js';
import { startPresenterSession } from './presenter/session.js';
import { normalizeLang } from '../lib/i18n.js';
import { loadThemeById } from '../lib/theme.js';
import { attachStageScale } from './presenter/stage-scale.js';
import { createEdgeHint } from './presenter/edge-hint.js';
import { createSessionStatePoster } from './presenter/session-state.js';
import {
  createPresenterDeckController,
  normalizeNotesStrings,
} from './presenter/deck-controller.js';
import { attachPresenterKeys } from './presenter/keys.js';
import { ensureOtherLanguageFollowAlong } from './presenter/translate-fill.js';
import {
  applyLikertInteractionStateToStage,
  applyPollInteractionStateToStage,
} from './presenter/interactions.js';
import { createPresenterToolsMenu } from './presenter/tools-menu.js';
import { createPresenterLangSeg } from './presenter/lang-seg.js';
import { createPresenterInteractionControls } from './presenter/interaction-controls.js';
import { createPresenterControlToggle } from './presenter/control-toggle.js';
import { createPresenterStageScaffold } from './presenter/stage-scaffold.js';
import { createPresenterFullscreenController } from './presenter/fullscreen.js';

export async function renderPresenter(
  root,
  id,
  { nav, user } = {}
) {
  const startUrl = new URL(location.href);
  const lang = startUrl.searchParams.get('lang');
  const activeLang =
    lang === 'nl' || lang === 'en-GB' ? lang : null;
  const langQs =
    lang === 'nl' || lang === 'en-GB'
      ? `?lang=${encodeURIComponent(lang)}`
      : '';
  let pres = await api(`/api/presentations/${id}${langQs}`);
  const theme = await loadThemeById(pres?.theme);
  const modeLang =
    activeLang ||
    normalizeLang(pres?.i18n?.active) ||
    normalizeLang(pres?.i18n?.dominant) ||
    'nl';
  normalizeNotesStrings(pres);
  const shell = h('div', { class: 'presenter-shell' });
  const top = h('div', { class: 'presenter-topbar' });
  const actions = h('div', { class: 'presenter-actions' });
  let sessionId = null;
  let sessionPresId = null;
  let sessionFollowCodes = null;
  let controlEnabled = false;
  let eventsEs = null;
  const lastInteractionBySlideId = new Map();
  let postSessionState = () => {};
  const copyText = async (label, text) => {
    try {
      await navigator.clipboard?.writeText?.(text);
    } catch {
      // Fallback
      prompt(label, text);
    }
  };

  // Developer convenience: show /go + 4-letter code in the top bar (outside the slide).
  const followCodesPill = h('div', {
    class: 'presenter-followcodes',
    hidden: true,
    title: 'Follow-along: /go + code',
  });
  const followCodesText = h('div', {
    class: 'presenter-followcodes-text',
    text: '',
  });
  const followCodesCopyBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Copy /go + code',
    disabled: true,
    onclick: async () => {
      if (!sessionFollowCodes) return;
      const code =
        (modeLang === 'nl'
          ? sessionFollowCodes?.nl
          : sessionFollowCodes?.en) ||
        sessionFollowCodes?.nl ||
        sessionFollowCodes?.en;
      if (!code) return;
      const payload = `/go ${code}`;
      try {
        await navigator.clipboard?.writeText?.(payload);
      } catch {
        // Fallback
        prompt('Copy:', payload);
      }
    },
  });
  followCodesPill.append(
    followCodesText,
    followCodesCopyBtn
  );

  const translatePill = h('div', {
    class: 'pill',
    hidden: true,
    text: '',
  });

  const toolsMenu = createPresenterToolsMenu({
    h,
    modeLang,
    getSessionId: () => sessionId,
    getSessionPresentationId: () => sessionPresId,
    copyText,
    followCodesPill,
    followCodesCopyBtn,
  });
  const toolsWrap = toolsMenu.el;
  const interactionCtl = createPresenterInteractionControls({
    h,
    api,
    getSessionId: () => sessionId,
    getCurrentSlide: () => deckCtl?.getState?.()?.current || null,
    getInteractionStateBySlideId: (slideId) =>
      lastInteractionBySlideId.get(slideId) || null,
  });
  const interactionPill = interactionCtl.el;

  const langCtl = createPresenterLangSeg({
    h,
    modeLang,
    getCurrentSlideId: () => deckCtl?.getState?.()?.current?.id || '',
  });
  const langSeg = langCtl.el;

  const animator = createPresenterAnimator();
  const goToEditor = () => {
    const lang = startUrl.searchParams.get('lang');
    const slideId = deckCtl?.getState?.()?.current?.id || '';
    const u = new URL(`/app/${id}`, location.origin);
    if (lang === 'nl' || lang === 'en-GB') u.searchParams.set('lang', lang);
    if (slideId) u.searchParams.set('slideId', slideId);
    const dest = u.pathname + u.search;
    // Prefer SPA navigation; fallback to hard navigation (works even in a fresh tab).
    if (typeof nav === 'function') nav(dest);
    else location.href = dest;
  };
  const fullscreenCtl = createPresenterFullscreenController({ shell });
  const syncFullscreenClass = fullscreenCtl.syncFullscreenClass;
  const toggleFullscreen = fullscreenCtl.toggleFullscreen;

  let closeSessionEvents = null;
  let keepAliveTid = null;

  // Deck-level presenter stepping ("Stappen"). Controlled from the editor settings modal
  // and persisted with the presentation (single source of truth).
  let stepParagraphs = !!pres?.settings?.stepParagraphs;
  let deckCtl = null;

  actions.append(
    // Notes companion + remote control
    langSeg,
    translatePill,
    interactionPill,
    toolsWrap,
    createPresenterControlToggle({
      h,
      api,
      getSessionId: () => sessionId,
      setControlEnabled: (enabled) => {
        controlEnabled = !!enabled;
      },
    }).el,
    h('button', {
      class: 'btn btn-secondary',
      text: 'Bewerken',
      onclick: () => goToEditor(),
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Volledig scherm',
      onclick: () => toggleFullscreen(),
    }),
    h('div', {
      class: 'presenter-help',
      text: '←/→ of Spatie · F volledig scherm · Esc bewerken/afsluiten',
    })
  );

  top.append(
    h('div', {
      class: 'presenter-title',
      text: pres.title,
    }),
    actions
  );

  const {
    deck,
    stageWrap,
    stage,
    progress,
    progressText,
    progressFill,
    edgeHint,
  } = createPresenterStageScaffold({ h, pres });
  const edgeHintCtl = createEdgeHint(edgeHint);
  shell.append(top, deck, progress);
  root.append(shell);

  const detachStageScale = attachStageScale(
    stageWrap,
    stage,
    {
      baseW: 1600,
      baseH: 900,
    }
  );

  deckCtl = createPresenterDeckController({
    h,
    api,
    presentationId: id,
    langQs,
    stage,
    theme,
    renderSlideElement,
    cleanupSlideRuntimes,
    animator,
    pauseVideoEmbeds,
    activateVideoEmbeds,
    step: {
      applyCardsVisibility,
      applyChartVisibility,
      applyFragmentsVisibility,
      applyImageZoomStep,
      collectCardsForSlide,
      collectChartFragmentsForSlide,
      collectFragmentsForSlide,
      collectImageZoomSteps,
      getStepMode,
    },
    progressText,
    progressFill,
    onEdgeHint: (msg) => edgeHintCtl.show(msg),
    onPostState: (payload) => {
      postSessionState(payload);
      try {
        const sid = String(payload?.slideId || '').trim();
        if (sid && lastInteractionBySlideId.has(sid)) {
          const st = lastInteractionBySlideId.get(sid);
          if (String(st?.type || '') === 'likert')
            applyLikertInteractionStateToStage(stage, st);
          else applyPollInteractionStateToStage(stage, st);
        }
      } catch {
        // ignore
      }
      interactionCtl.sync();
    },
    getSessionReady: () => !!(sessionId && sessionPresId),
    getFollowCodes: () => sessionFollowCodes,
    getStepParagraphs: () => stepParagraphs,
    setStepParagraphs: (v) => {
      stepParagraphs = !!v;
    },
  });
  // Ensure initial step mode is applied to the current slide.
  deckCtl?.setStepModeEnabled?.(stepParagraphs);

  const statePoster = createSessionStatePoster({
    api,
    getSessionId: () => sessionId,
    getSessionPresentationId: () => sessionPresId,
    getCurrentSlide: () =>
      deckCtl?.getState?.()?.current || null,
    getCurrentIndex: () => deckCtl?.getState?.()?.idx ?? 0,
    getStepParagraphs: () => stepParagraphs,
  });
  postSessionState = (partial) =>
    statePoster.postSessionState(partial);

  const syncInteractionUi = () => interactionCtl.sync();

  const startSlideId =
    startUrl.searchParams.get('slideId') ||
    startUrl.searchParams.get('s') ||
    '';
  deckCtl.setPresentation(pres, {
    keepCurrentSlideId: startSlideId,
  });
  syncInteractionUi();

  const detachKeys = attachPresenterKeys({
    onNext: () => deckCtl?.next?.(),
    onPrev: () => deckCtl?.prev?.(),
    onHome: () => deckCtl?.show?.(0),
    onEnd: () => {
      const n = deckCtl?.getState?.()?.slidesCount || 0;
      deckCtl?.show?.(Math.max(0, n - 1));
    },
    onToggleFullscreen: () => toggleFullscreen(),
    onEscape: () => {
      if (document.fullscreenElement)
        document.exitFullscreen();
      else goToEditor();
    },
  });
  document.addEventListener(
    'fullscreenchange',
    syncFullscreenClass
  );
  syncFullscreenClass();

  // Create presenter session (for notes companion)
  try {
    const sess = await startPresenterSession({
      api,
      presentationId: id,
      onNext: () => deckCtl?.next?.(),
      onPrev: () => deckCtl?.prev?.(),
      onGoto: (slideIndex) => {
        const cur = deckCtl?.getState?.()?.idx ?? 0;
        deckCtl?.show?.(Number(slideIndex ?? cur));
      },
      onControlEnabled: (enabled) => {
        controlEnabled = !!enabled;
      },
      onDeckUpdated: (data) => {
        // Live-update deck when a question is promoted into the presentation.
        if (
          data?.presentationId &&
          String(data.presentationId) !== String(id)
        )
          return;
        deckCtl
          ?.refreshDeck?.()
          .then(() => {
            const nextPres =
              deckCtl?.getState?.()?.presentation || null;
            if (nextPres) pres = nextPres;
          })
          .catch(() => {});
      },
      onInteractionState: (data) => {
        const slideId = String(data?.slideId || '').trim();
        if (!slideId) return;
        lastInteractionBySlideId.set(slideId, data);
        if (String(data?.type || '') === 'likert')
          applyLikertInteractionStateToStage(stage, data);
        else if (String(data?.type || '') === 'poll')
          applyPollInteractionStateToStage(stage, data);
        // feedback: no stage UI updates (not displayed on slide)
        syncInteractionUi();
      },
    });
    sessionId = sess?.sessionId || null;
    sessionPresId = id;
    sessionFollowCodes = sess?.followCodes || null;
    closeSessionEvents = sess?.close || null;

    if (sessionFollowCodes) {
      try {
        const code =
          (modeLang === 'nl'
            ? sessionFollowCodes?.nl
            : sessionFollowCodes?.en) ||
          sessionFollowCodes?.nl ||
          sessionFollowCodes?.en;
        followCodesText.textContent = code
          ? `/go ${code}`
          : '/go';
        followCodesPill.hidden = !code;
        followCodesCopyBtn.disabled = !code;
      } catch {
        // ignore
      }
      // Re-render slides now that follow codes are available.
      // The deck is initially rendered before the presenter session is created,
      // so follow-invite slides would otherwise miss the "Alternative" codes block.
      try {
        const curId =
          deckCtl?.getState?.()?.current?.id || '';
        deckCtl?.setPresentation?.(pres, {
          keepCurrentSlideId: curId,
        });
        if (curId && lastInteractionBySlideId.has(curId)) {
          const st = lastInteractionBySlideId.get(curId);
          if (String(st?.type || '') === 'likert')
            applyLikertInteractionStateToStage(stage, st);
          else applyPollInteractionStateToStage(stage, st);
        }
      } catch {
        // ignore
      }
    }
    toolsMenu.syncEnabled();
    // Keep the session "live" while the presenter is talking (even if no slide/step changes happen).
    if (sessionId) {
      try {
        if (keepAliveTid) clearInterval(keepAliveTid);
      } catch {}
      keepAliveTid = setInterval(() => {
        try {
          const st = deckCtl?.getState?.();
          const current = st?.current;
          if (!current) return;
          postSessionState({
            slideId: current.id,
            slideIndex: st?.idx ?? 0,
            stepIdx: st?.stepIdx ?? 0,
            stepParagraphs,
          });
        } catch {
          // ignore
        }
      }, 25_000);
      keepAliveTid.unref?.();
    }
  } catch {
    // Ignore: presenter works without notes session
  }

  // Background: ensure the other-language follow-along can render (fill missing only; preserve any manual translations).
  ensureOtherLanguageFollowAlong({
    api,
    presentationId: id,
    pres,
    activeLang,
    translatePill,
  });

  // Let the SPA router unmount this view cleanly (pushState navigation doesn't fire popstate).
  return () => {
    animator.cancel();
    try {
      const section =
        stage?.querySelector?.('.deck-slide.is-active') ||
        null;
      if (section) pauseVideoEmbeds(section);
    } catch {}
    cleanupSlideRuntimes(stage);
    try {
      stage.innerHTML = '';
    } catch {}
    try {
      detachKeys?.();
    } catch {}
    document.removeEventListener(
      'fullscreenchange',
      syncFullscreenClass
    );
    document.documentElement.classList.remove(
      'is-fullscreen'
    );
    if (typeof closeSessionEvents === 'function')
      closeSessionEvents();
    closeSessionEvents = null;
    toolsMenu.cleanup();
    try {
      detachStageScale?.();
    } catch {}
    edgeHintCtl.destroy();
    if (keepAliveTid) {
      try {
        clearInterval(keepAliveTid);
      } catch {}
      keepAliveTid = null;
    }
    if (document.fullscreenElement) {
      try {
        const p =
          document.exitFullscreen &&
          document.exitFullscreen();
        if (p?.catch) p.catch(() => {});
      } catch {}
    }
  };
}
