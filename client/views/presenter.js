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
import {
  applyLikertInteractionStateToStage,
  applyPollInteractionStateToStage,
} from './presenter/interactions.js';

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

  // Presenter tools menu (keeps topbar uncluttered).
  let detachToolsUi = () => {};
  const toolsWrap = h('div', { class: 'presenter-tools' });
  const toolsBtn = h('button', {
    class: 'btn btn-secondary presenter-tools-btn',
    text: 'Tools',
    title:
      'Sessietools (notes / kopieer link / follow code)',
    type: 'button',
  });
  const toolsPopover = h('div', {
    class: 'presenter-tools-popover',
    role: 'menu',
  });
  toolsBtn.setAttribute('aria-haspopup', 'true');
  toolsBtn.setAttribute('aria-expanded', 'false');
  const closeTools = () => {
    toolsWrap.classList.remove('is-open');
    toolsBtn.setAttribute('aria-expanded', 'false');
    toolsBtn.classList.remove('is-active');
  };
  const openTools = () => {
    toolsWrap.classList.add('is-open');
    toolsBtn.setAttribute('aria-expanded', 'true');
    toolsBtn.classList.add('is-active');
  };
  const toggleTools = () => {
    const isOpen = toolsWrap.classList.toggle('is-open');
    toolsBtn.setAttribute(
      'aria-expanded',
      isOpen ? 'true' : 'false'
    );
    toolsBtn.classList.toggle('is-active', isOpen);
  };
  toolsBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    toggleTools();
  });

  // Tools popover: two companion sections (convention).
  const presenterSectionTitle = h('div', {
    class: 'presenter-tools-title',
    text: 'Presenter companion',
  });
  const presenterSectionHint = h('div', {
    class: 'help presenter-tools-hint',
    text: 'Speaker notes view (for the presenter). Share this link with yourself on another device.',
  });
  const presenterOpenBtn = h('button', {
    class: 'btn btn-secondary presenter-tools-item',
    role: 'menuitem',
    type: 'button',
    disabled: true,
    text: 'Open ↗',
    onclick: () => {
      if (!sessionId) return;
      closeTools();
      const u = new URL(
        `/notes/${sessionId}`,
        location.origin
      );
      window.open(u.toString(), '_blank');
    },
  });
  const presenterCopyBtn = h('button', {
    class: 'btn btn-secondary presenter-tools-item',
    role: 'menuitem',
    type: 'button',
    disabled: true,
    text: 'Copy link',
    onclick: async () => {
      if (!sessionId) return;
      closeTools();
      const u = new URL(
        `/notes/${sessionId}`,
        location.origin
      );
      await copyText(
        'Copy presenter companion link:',
        u.toString()
      );
    },
  });
  const presenterSectionActions = h('div', {
    class: 'presenter-tools-actions',
  });
  presenterSectionActions.append(
    presenterOpenBtn,
    presenterCopyBtn
  );

  const audienceSectionTitle = h('div', {
    class: 'presenter-tools-title',
    text: 'Audience companion',
  });
  const audienceSectionHint = h('div', {
    class: 'help presenter-tools-hint',
    text: 'Public follow-along view (slides + Q&A + interactions). Share this link with your audience.',
  });
  const audienceOpenBtn = h('button', {
    class: 'btn btn-secondary presenter-tools-item',
    role: 'menuitem',
    type: 'button',
    disabled: true,
    text: 'Open ↗',
    onclick: () => {
      if (!sessionPresId) return;
      closeTools();
      const u = new URL(
        `/follow/${sessionPresId}`,
        location.origin
      );
      u.searchParams.set(
        'lang',
        modeLang === 'en-GB' ? 'en-GB' : 'nl'
      );
      window.open(u.toString(), '_blank');
    },
  });
  const audienceCopyBtn = h('button', {
    class: 'btn btn-secondary presenter-tools-item',
    role: 'menuitem',
    type: 'button',
    disabled: true,
    text: 'Copy link',
    onclick: async () => {
      if (!sessionPresId) return;
      closeTools();
      const u = new URL(
        `/follow/${sessionPresId}`,
        location.origin
      );
      u.searchParams.set(
        'lang',
        modeLang === 'en-GB' ? 'en-GB' : 'nl'
      );
      await copyText(
        'Copy audience companion link:',
        u.toString()
      );
    },
  });
  const audienceSectionActions = h('div', {
    class: 'presenter-tools-actions',
  });
  audienceSectionActions.append(
    audienceOpenBtn,
    audienceCopyBtn
  );

  followCodesCopyBtn.textContent = 'Copy';
  followCodesCopyBtn.addEventListener(
    'click',
    () => closeTools(),
    { capture: true }
  );

  toolsPopover.append(
    presenterSectionTitle,
    presenterSectionHint,
    presenterSectionActions,
    audienceSectionTitle,
    audienceSectionHint,
    audienceSectionActions,
    followCodesPill
  );
  toolsWrap.append(toolsBtn, toolsPopover);

  // Dismiss on outside click + Escape (keeps UX crisp).
  const onDocClick = (ev) => {
    if (!toolsWrap.classList.contains('is-open')) return;
    const t = ev?.target;
    if (!t) return;
    if (toolsWrap.contains(t)) return;
    closeTools();
  };
  const onDocKeyDown = (ev) => {
    if (ev?.key !== 'Escape') return;
    if (!toolsWrap.classList.contains('is-open')) return;
    closeTools();
    try {
      toolsBtn.focus();
    } catch {}
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKeyDown);
  detachToolsUi = () => {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onDocKeyDown);
  };

  const interactionPill = h('div', {
    class: 'row',
    hidden: true,
  });
  const interactionText = h('div', {
    class: 'pill',
    text: '',
    title: 'Interactie status',
  });
  const feedbackDownloadBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Download',
    disabled: true,
    title: 'Download feedback (CSV) voor deze slide',
    onclick: () => {
      const cur = deckCtl?.getState?.()?.current || null;
      if (
        !sessionId ||
        !cur ||
        cur.type !== 'feedback-slide'
      )
        return;
      try {
        const url = `/api/present-sessions/${encodeURIComponent(
          sessionId
        )}/feedback/${encodeURIComponent(cur.id)}.csv`;
        window.open(url, '_blank', 'noopener,noreferrer');
      } catch {
        // ignore
      }
    },
  });
  const pollOpenBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Open',
    disabled: true,
    onclick: async () => {
      const cur = deckCtl?.getState?.()?.current || null;
      if (
        !sessionId ||
        !cur ||
        (cur.type !== 'poll-slide' &&
          cur.type !== 'likert-slide' &&
          cur.type !== 'likert-slider-slide' &&
          cur.type !== 'feedback-slide')
      )
        return;
      try {
        await api(
          `/api/present-sessions/${encodeURIComponent(
            sessionId
          )}/interactions/${encodeURIComponent(
            cur.id
          )}/open`,
          { method: 'POST', body: '{}' }
        );
      } catch {
        // ignore
      }
    },
  });
  const pollCloseBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Sluit',
    disabled: true,
    onclick: async () => {
      const cur = deckCtl?.getState?.()?.current || null;
      if (
        !sessionId ||
        !cur ||
        (cur.type !== 'poll-slide' &&
          cur.type !== 'likert-slide' &&
          cur.type !== 'likert-slider-slide' &&
          cur.type !== 'feedback-slide')
      )
        return;
      try {
        await api(
          `/api/present-sessions/${encodeURIComponent(
            sessionId
          )}/interactions/${encodeURIComponent(
            cur.id
          )}/close`,
          { method: 'POST', body: '{}' }
        );
      } catch {
        // ignore
      }
    },
  });
  const pollResetBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Reset',
    disabled: true,
    onclick: async () => {
      const cur = deckCtl?.getState?.()?.current || null;
      if (
        !sessionId ||
        !cur ||
        (cur.type !== 'poll-slide' &&
          cur.type !== 'likert-slide' &&
          cur.type !== 'likert-slider-slide' &&
          cur.type !== 'feedback-slide')
      )
        return;
      if (!confirm('Reset resultaten?')) return;
      try {
        await api(
          `/api/present-sessions/${encodeURIComponent(
            sessionId
          )}/interactions/${encodeURIComponent(
            cur.id
          )}/reset`,
          { method: 'POST', body: '{}' }
        );
      } catch {
        // ignore
      }
    },
  });
  interactionPill.append(
    interactionText,
    feedbackDownloadBtn,
    pollOpenBtn,
    pollCloseBtn,
    pollResetBtn
  );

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
      const currentId =
        deckCtl?.getState?.()?.current?.id || '';
      const u = new URL(location.href);
      u.searchParams.set('lang', 'nl');
      if (currentId)
        u.searchParams.set('slideId', currentId);
      else u.searchParams.delete('slideId');
      location.href = `${
        u.pathname
      }?${u.searchParams.toString()}`;
    },
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () => {
      if (modeLang === 'en-GB') return;
      const currentId =
        deckCtl?.getState?.()?.current?.id || '';
      const u = new URL(location.href);
      u.searchParams.set('lang', 'en-GB');
      if (currentId)
        u.searchParams.set('slideId', currentId);
      else u.searchParams.delete('slideId');
      location.href = `${
        u.pathname
      }?${u.searchParams.toString()}`;
    },
  });
  langSeg.append(btnNl, btnEn);
  const syncLangUi = () => {
    btnNl.classList.toggle('is-active', modeLang === 'nl');
    btnEn.classList.toggle(
      'is-active',
      modeLang === 'en-GB'
    );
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
  // Presenter-only slide-to-slide transitions (deck-level setting).
  // Keep defaults conservative: no motion unless the deck explicitly opts in.
  try {
    const presetRaw = String(
      pres?.settings?.transitions?.preset || ''
    ).trim();
    const preset =
      presetRaw === 'fade' || presetRaw === 'none'
        ? presetRaw
        : 'none';
    stageWrap.dataset.slideTransition = preset;
  } catch {
    stageWrap.dataset.slideTransition = 'none';
  }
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
      collectCardsForSlide,
      collectChartFragmentsForSlide,
      collectFragmentsForSlide,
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
      syncInteractionUi();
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

  const syncInteractionUi = () => {
    const cur = deckCtl?.getState?.()?.current || null;
    const interactionType =
      !!cur &&
      (cur.type === 'poll-slide' ||
        cur.type === 'likert-slide' ||
        cur.type === 'likert-slider-slide' ||
        cur.type === 'feedback-slide')
        ? cur.type === 'likert-slide' ||
          cur.type === 'likert-slider-slide'
          ? 'likert'
          : cur.type === 'feedback-slide'
          ? 'feedback'
          : 'poll'
        : null;
    const isInteractive = !!interactionType;
    interactionPill.hidden = !(sessionId && isInteractive);
    pollOpenBtn.disabled = !(sessionId && isInteractive);
    pollCloseBtn.disabled = !(sessionId && isInteractive);
    pollResetBtn.disabled = !(sessionId && isInteractive);
    feedbackDownloadBtn.disabled = !(
      sessionId && interactionType === 'feedback'
    );
    if (!sessionId || !isInteractive) {
      interactionText.textContent = '';
      return;
    }
    const st = lastInteractionBySlideId.get(cur.id) || null;
    const open =
      st?.open != null
        ? !!st.open
        : String(st?.status || '') !== 'closed';
    const total = Math.max(0, Number(st?.total || 0) || 0);
    interactionText.textContent =
      interactionType === 'feedback'
        ? `Feedback: ${
            open ? 'open' : 'gesloten'
          } · ${total} reacties`
        : `${
            interactionType === 'likert' ? 'Likert' : 'Poll'
          }: ${
            open ? 'open' : 'gesloten'
          } · ${total} stemmen`;
  };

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
    if (sessionId) {
      presenterOpenBtn.disabled = false;
      presenterCopyBtn.disabled = false;
    }
    if (sessionPresId) {
      audienceOpenBtn.disabled = false;
      audienceCopyBtn.disabled = false;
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
    try {
      detachToolsUi?.();
    } catch {}
    detachToolsUi = () => {};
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
