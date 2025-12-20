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
  collectCardsForSlide,
  collectChartFragmentsForSlide,
  collectFragmentsForSlide,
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

export async function renderPresenter(
  root,
  id,
  { nav, user } = {}
) {
  const startUrl = new URL(location.href);
  const lang = startUrl.searchParams.get('lang');
  const activeLang = lang === 'nl' || lang === 'en-GB' ? lang : null;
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
  const LS_STEP_KEY = 'presenter.stepParagraphs';
  let sessionId = null;
  let sessionPresId = null;
  let sessionFollowCodes = null;
  let controlEnabled = false;
  let eventsEs = null;
  let postSessionState = () => {};
  const notesBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Notes companion',
    disabled: true,
    onclick: () => {
      if (!sessionId) return;
      const u = new URL(`/notes-join/${sessionId}`, location.origin);
      window.open(u.pathname + u.search, '_blank');
    },
  });
  const copyJoinBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Kopieer link',
    disabled: true,
    onclick: async () => {
      if (!sessionId) return;
      const u = new URL(`/notes/${sessionId}`, location.origin);
      const url = u.toString();
      try {
        await navigator.clipboard?.writeText?.(url);
      } catch {
        // Fallback
        prompt('Kopieer deze link:', url);
      }
    },
  });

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
        modeLang === 'nl'
          ? sessionFollowCodes?.nl
          : sessionFollowCodes?.en;
      if (!code) return;
      const goUrl = new URL('/go', location.origin).toString();
      const payload = `${goUrl}  ${code}`;
      try {
        await navigator.clipboard?.writeText?.(payload);
      } catch {
        // Fallback
        prompt('Copy:', payload);
      }
    },
  });
  followCodesPill.append(followCodesText, followCodesCopyBtn);

  const translatePill = h('div', {
    class: 'pill',
    hidden: true,
    text: '',
  });

  const langSeg = h('div', {
    class: 'sb-segmented presenter-lang-seg',
    title: 'Taalmodus (presenteren)',
  });
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () => {
      if (modeLang === 'nl') return;
      const currentId = deckCtl?.getState?.()?.current?.id || '';
      const u = new URL(location.href);
      u.searchParams.set('lang', 'nl');
      if (currentId) u.searchParams.set('slideId', currentId);
      else u.searchParams.delete('slideId');
      location.href = `${u.pathname}?${u.searchParams.toString()}`;
    },
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () => {
      if (modeLang === 'en-GB') return;
      const currentId = deckCtl?.getState?.()?.current?.id || '';
      const u = new URL(location.href);
      u.searchParams.set('lang', 'en-GB');
      if (currentId) u.searchParams.set('slideId', currentId);
      else u.searchParams.delete('slideId');
      location.href = `${u.pathname}?${u.searchParams.toString()}`;
    },
  });
  langSeg.append(btnNl, btnEn);
  const syncLangUi = () => {
    btnNl.classList.toggle('is-active', modeLang === 'nl');
    btnEn.classList.toggle('is-active', modeLang === 'en-GB');
  };
  syncLangUi();

  const animator = createPresenterAnimator();
  const syncFullscreenClass = () => {
    // Use a class as a reliable cross-browser hook for fullscreen styling.
    document.documentElement.classList.toggle(
      'is-fullscreen',
      !!document.fullscreenElement
    );
  };
  const goToEditor = () => {
    const lang = startUrl.searchParams.get('lang');
    const qs =
      lang === 'nl' || lang === 'en-GB'
        ? `?lang=${encodeURIComponent(lang)}`
        : '';
    // Prefer SPA navigation; fallback to hard navigation (works even in a fresh tab).
    if (typeof nav === 'function') nav(`/app/${id}${qs}`);
    else location.href = `/app/${id}${qs}`;
  };
  const toggleFullscreen = () => {
    // Prefer fullscreening the presenter container (more reliable than fullscreening <html> in some browsers).
    if (!document.fullscreenElement) {
      const p =
        (shell.requestFullscreen &&
          shell.requestFullscreen()) ||
        (document.documentElement.requestFullscreen &&
          document.documentElement.requestFullscreen());
      if (p?.catch) p.catch(() => {});
    } else {
      const p =
        document.exitFullscreen &&
        document.exitFullscreen();
      if (p?.catch) p.catch(() => {});
    }
  };

  let closeSessionEvents = null;
  let keepAliveTid = null;

  let stepParagraphs =
    (localStorage.getItem(LS_STEP_KEY) ?? '1') !== '0';
  let deckCtl = null;
  const stepToggle = h('label', {
    class: 'presenter-toggle',
  });
  const stepInput = h('input', {
    type: 'checkbox',
    checked: stepParagraphs,
  });
  const stepText = h('span', {
    text: 'Tekst stap voor stap',
  });
  stepToggle.append(stepInput, stepText);
  stepInput.addEventListener('change', () => {
    stepParagraphs = !!stepInput.checked;
    localStorage.setItem(
      LS_STEP_KEY,
      stepParagraphs ? '1' : '0'
    );
    deckCtl?.setStepModeEnabled?.(stepParagraphs);
  });

  actions.append(
    // Notes companion + remote control
    langSeg,
    notesBtn,
    copyJoinBtn,
    followCodesPill,
    translatePill,
    (() => {
      const label = h('label', {
        class: 'presenter-toggle',
      });
      const input = h('input', {
        type: 'checkbox',
        checked: false,
      });
      const text = h('span', {
        text: 'AB',
        title: 'Afstandsbediening (remote control)',
      });
      label.append(input, text);
      input.addEventListener('change', async () => {
        if (!sessionId) {
          input.checked = false;
          return;
        }
        const on = !!input.checked;
        try {
          await api(
            `/api/present-sessions/${sessionId}/control/${
              on ? 'enable' : 'disable'
            }`,
            { method: 'POST', body: '{}' }
          );
          controlEnabled = on;
          label.classList.toggle('is-active', on);
        } catch (e) {
          input.checked = false;
          controlEnabled = false;
          label.classList.remove('is-active');
          // eslint-disable-next-line no-alert
          alert(String(e?.message || e));
        }
      });
      return label;
    })(),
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
    stepToggle,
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

  const deck = h('div', {
    id: 'deck',
    class: 'deck',
    'aria-live': 'polite',
  });
  const stageWrap = h('div', { class: 'deck-stage' });
  // Slides are designed at a fixed px layout (1600×900). In non-fullscreen mode
  // the available stage area can be smaller, so we scale the whole stage to fit
  // (like embeds/exports) instead of cropping slide content.
  const stage = h('div', { class: 'deck-stage-inner' });
  stageWrap.append(stage);
  const progress = h('div', {
    class: 'presenter-progress',
  });
  const progressText = h('div', {
    class: 'presenter-progress-text',
  });
  const progressBar = h('div', {
    class: 'presenter-progress-bar',
  });
  const progressFill = h('div', {
    class: 'presenter-progress-fill',
  });
  progressBar.append(progressFill);
  const edgeHint = h('div', {
    class: 'presenter-edge-hint',
    text: '',
  });
  const edgeHintCtl = createEdgeHint(edgeHint);
  progress.append(progressText, progressBar);

  deck.append(stageWrap, edgeHint);
  shell.append(top, deck, progress);
  root.append(shell);

  const detachStageScale = attachStageScale(stageWrap, stage, {
    baseW: 1600,
    baseH: 900,
  });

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
      collectCardsForSlide,
      collectChartFragmentsForSlide,
      collectFragmentsForSlide,
      getStepMode,
    },
    progressText,
    progressFill,
    onEdgeHint: (msg) => edgeHintCtl.show(msg),
    onPostState: (payload) => postSessionState(payload),
    getSessionReady: () => !!(sessionId && sessionPresId),
    getFollowCodes: () => sessionFollowCodes,
    getStepParagraphs: () => stepParagraphs,
    setStepParagraphs: (v) => {
      stepParagraphs = !!v;
      stepInput.checked = stepParagraphs;
    },
  });

  const statePoster = createSessionStatePoster({
    api,
    getSessionId: () => sessionId,
    getSessionPresentationId: () => sessionPresId,
    getCurrentSlide: () => deckCtl?.getState?.()?.current || null,
    getCurrentIndex: () => deckCtl?.getState?.()?.idx ?? 0,
    getStepParagraphs: () => stepParagraphs,
  });
  postSessionState = (partial) => statePoster.postSessionState(partial);

  const startSlideId =
    startUrl.searchParams.get('slideId') || startUrl.searchParams.get('s') || '';
  deckCtl.setPresentation(pres, { keepCurrentSlideId: startSlideId });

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
      if (document.fullscreenElement) document.exitFullscreen();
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
        deckCtl?.refreshDeck?.()
          .then(() => {
            const nextPres = deckCtl?.getState?.()?.presentation || null;
            if (nextPres) pres = nextPres;
          })
          .catch(() => {});
      },
    });
    sessionId = sess?.sessionId || null;
    sessionPresId = id;
    sessionFollowCodes = sess?.followCodes || null;
    closeSessionEvents = sess?.close || null;
    
    if (sessionFollowCodes) {
      console.log('[Presenter] Received follow codes:', sessionFollowCodes);
      try {
        const goUrl = new URL('/go', location.origin).toString();
        const code =
          modeLang === 'nl'
            ? sessionFollowCodes?.nl
            : sessionFollowCodes?.en;
        followCodesText.textContent = code
          ? `Go: ${goUrl} · Code: ${code}`
          : `Go: ${goUrl}`;
        followCodesPill.hidden = false;
        followCodesCopyBtn.disabled = !code;
      } catch {
        // ignore
      }
      // Re-render slides now that follow codes are available.
      // The deck is initially rendered before the presenter session is created,
      // so follow-invite slides would otherwise miss the "Alternative" codes block.
      try {
        const curId = deckCtl?.getState?.()?.current?.id || '';
        deckCtl?.setPresentation?.(pres, { keepCurrentSlideId: curId });
      } catch {
        // ignore
      }
    }
    if (sessionId) {
      notesBtn.disabled = false;
      copyJoinBtn.disabled = false;
    }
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
      const section = stage?.querySelector?.('.deck-slide.is-active') || null;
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
