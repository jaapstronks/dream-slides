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
  // Back-compat: notes are optional; normalize to empty string
  for (const s of pres?.slides || []) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }
  const shell = h('div', { class: 'presenter-shell' });
  const top = h('div', { class: 'presenter-topbar' });
  const actions = h('div', { class: 'presenter-actions' });
  const LS_STEP_KEY = 'presenter.stepParagraphs';
  let idx = 0;
  let sessionId = null;
  let sessionPresId = null;
  let controlEnabled = false;
  let eventsEs = null;
  let postingState = false;
  let pendingPostedState = null;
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

  const translatePill = h('div', {
    class: 'pill',
    style: 'display:none',
    text: '',
  });

  const langSeg = h('div', {
    class: 'sb-segmented',
    style: 'width: 120px',
    title: 'Taalmodus (presenteren)',
  });
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () => {
      if (modeLang === 'nl') return;
      const currentId = pres?.slides?.[idx]?.id || '';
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
      const currentId = pres?.slides?.[idx]?.id || '';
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
    // Re-apply to current slide: enabling starts at 0; disabling shows all.
    const section = slides?.[idx];
    if (!section) return;
    const mode = getStepMode(section);
    if (!stepParagraphs || !mode) {
      stepIdx = Number.POSITIVE_INFINITY;
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      return;
    }

    // enabling: start from 0
    stepIdx = 0;
    if (mode === 'body') {
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyFragmentsVisibility(section, 0);
    } else if (mode === 'cards') {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(section, 0);
    } else if (mode === 'chart') {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(section, 0);
    }

    // Sync step setting to audience/notes.
    const current = presentSlides?.[idx];
    if (sessionId && sessionPresId && current) {
      postSessionState({
        slideId: current.id,
        slideIndex: idx,
        stepIdx,
        stepParagraphs,
      });
    }
  });

  const postSessionState = (partial) => {
    const current = presentSlides?.[idx];
    if (!sessionId || !sessionPresId || !current) return;
    pendingPostedState = {
      presentationId: sessionPresId,
      slideId: typeof partial?.slideId === 'string' ? partial.slideId : current.id,
      slideIndex:
        Number.isFinite(Number(partial?.slideIndex))
          ? Number(partial.slideIndex)
          : idx,
      slideType:
        typeof partial?.slideType === 'string'
          ? partial.slideType
          : String(current?.type || ''),
      stepIdx: Math.max(0, Number(partial?.stepIdx || 0) || 0),
      stepParagraphs: typeof partial?.stepParagraphs === 'boolean' ? partial.stepParagraphs : stepParagraphs,
      updatedAt: Date.now(),
    };
    if (postingState) return;
    postingState = true;
    const drain = async () => {
      while (pendingPostedState) {
        const payload = pendingPostedState;
        pendingPostedState = null;
        // eslint-disable-next-line no-await-in-loop
        await api(`/api/present-sessions/${sessionId}/state`, {
          method: 'POST',
          body: JSON.stringify(payload),
        }).catch(() => {});
      }
    };
    drain()
      .catch(() => {})
      .finally(() => {
        postingState = false;
        if (pendingPostedState) postSessionState(pendingPostedState);
      });
  };

  actions.append(
    // Notes companion + remote control
    langSeg,
    notesBtn,
    copyJoinBtn,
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
  let edgeHintTid = null;
  const showEdgeHint = (msg) => {
    try {
      if (edgeHintTid) clearTimeout(edgeHintTid);
    } catch {}
    edgeHint.textContent = String(msg || '').trim();
    edgeHint.classList.add('is-visible');
    edgeHintTid = setTimeout(() => {
      edgeHint.classList.remove('is-visible');
      edgeHintTid = null;
    }, 900);
  };
  progress.append(progressText, progressBar);

  deck.append(stageWrap, edgeHint);
  shell.append(top, deck, progress);
  root.append(shell);

  // Fixed-stage scaling: keep the slide layout readable without cropping.
  const BASE_W = 1600;
  const BASE_H = 900;
  const updateStageScale = () => {
    if (!stageWrap || !stage) return;
    const w = stageWrap.clientWidth || 1;
    const h = stageWrap.clientHeight || 1;
    const scale = Math.max(
      0.05,
      Math.min(w / BASE_W, h / BASE_H)
    );
    const sw = BASE_W * scale;
    const sh = BASE_H * scale;
    const left = Math.max(0, (w - sw) / 2);
    const top = Math.max(0, (h - sh) / 2);
    stage.style.left = `${left}px`;
    stage.style.top = `${top}px`;
    stage.style.transform = `scale(${scale})`;
  };
  updateStageScale();
  try {
    const ro = new ResizeObserver(() => updateStageScale());
    ro.observe(stageWrap);
  } catch {
    window.addEventListener('resize', updateStageScale, {
      passive: true,
    });
  }

  let presentSlides = (pres.slides || []).filter(
    (s) =>
      !(
        s?.type === 'follow-invite-slide' &&
        s?.content &&
        typeof s.content === 'object' &&
        s.content.enabled === false
      )
  );

  let slides = [];
  const mountSlides = () => {
    cleanupSlideRuntimes(stage);
    stage.innerHTML = '';
    slides = presentSlides.map((s) => {
      const section = h('section', {
        class: 'deck-slide',
        'data-slide-id': s.id,
      });
      section.append(renderSlideElement(s, { theme }));
      return section;
    });
    for (const s of slides) stage.append(s);
  };
  mountSlides();

  const startSlideId =
    startUrl.searchParams.get('slideId') ||
    startUrl.searchParams.get('s') ||
    '';
  const startIdx = startSlideId
    ? presentSlides.findIndex((s) => s.id === startSlideId)
    : -1;

  idx = startIdx >= 0 ? startIdx : 0;
  let stepIdx = 0;
  const clamp = (n) =>
    Math.max(0, Math.min(slides.length - 1, n));
  const show = (i) => {
    const prevSection = slides?.[idx] || null;
    idx = clamp(i);
    slides.forEach((s, j) =>
      s.classList.toggle('is-active', j === idx)
    );
    progressText.textContent = `${idx + 1} / ${
      slides.length
    }`;
    progressFill.style.width = slides.length
      ? `${((idx + 1) / slides.length) * 100}%`
      : '0%';

    // Reset stepping when a new slide is shown.
    stepIdx = 0;
    const section = slides[idx];
    const mode = getStepMode(section);
    if (!stepParagraphs || !mode) {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
    } else if (mode === 'body') {
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyFragmentsVisibility(section, 0);
    } else if (mode === 'cards') {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(section, 0);
    } else if (mode === 'chart') {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyChartVisibility(section, 0);
    }

    animator.runSlideAnimations(section);

    // Video safety: make sure videos can't keep playing when their slide isn't active.
    // Also enables autoplay only when the slide becomes active.
    if (prevSection && prevSection !== section)
      pauseVideoEmbeds(prevSection);
    activateVideoEmbeds(section);

    // Sync slide + step state
    const current = presentSlides?.[idx];
    if (sessionId && sessionPresId && current) {
      postSessionState({
        slideId: current.id,
        slideIndex: idx,
        stepIdx,
        stepParagraphs,
      });
    }
  };

  const refreshDeck = async () => {
    const currentId = presentSlides?.[idx]?.id || '';
    try {
      const next = await api(`/api/presentations/${id}${langQs}`);
      // Normalize notes strings (back-compat).
      for (const s of next?.slides || []) {
        if (!s || typeof s !== 'object') continue;
        if (typeof s.notes !== 'string') s.notes = '';
      }
      pres = next;
      // Recompute slide list + remount.
      presentSlides = (pres.slides || []).filter(
        (s) =>
          !(
            s?.type === 'follow-invite-slide' &&
            s?.content &&
            typeof s.content === 'object' &&
            s.content.enabled === false
          )
      );
      mountSlides();
      // Keep current slide if possible.
      const nextIdx = currentId
        ? presentSlides.findIndex((s) => s?.id === currentId)
        : -1;
      idx = nextIdx >= 0 ? nextIdx : clamp(idx);
      show(idx);
    } catch {
      // ignore
    }
  };
  const next = () => {
    const section = slides[idx];
    if (stepParagraphs) {
      const mode = getStepMode(section);
      if (mode === 'body') {
        const frags = collectFragmentsForSlide(section);
        if (stepIdx < frags.length) {
          stepIdx += 1;
          applyFragmentsVisibility(section, stepIdx);
          postSessionState({
            slideId: presentSlides?.[idx]?.id || '',
            slideIndex: idx,
            stepIdx,
            stepParagraphs,
          });
          return;
        }
      }
      if (mode === 'cards') {
        const cards = collectCardsForSlide(section);
        if (stepIdx < cards.length) {
          stepIdx += 1;
          applyCardsVisibility(section, stepIdx);
          postSessionState({
            slideId: presentSlides?.[idx]?.id || '',
            slideIndex: idx,
            stepIdx,
            stepParagraphs,
          });
          return;
        }
      }
      if (mode === 'chart') {
        const frags = collectChartFragmentsForSlide(section);
        if (stepIdx < frags.length) {
          stepIdx += 1;
          applyChartVisibility(section, stepIdx);
          postSessionState({
            slideId: presentSlides?.[idx]?.id || '',
            slideIndex: idx,
            stepIdx,
            stepParagraphs,
          });
          return;
        }
      }
    }
    if (idx >= slides.length - 1) {
      showEdgeHint('Einde van de presentatie.');
      return;
    }
    show(idx + 1);
  };
  const prev = () => {
    const section = slides[idx];
    if (stepParagraphs) {
      const mode = getStepMode(section);
      if (mode === 'body') {
        if (stepIdx > 0) {
          stepIdx -= 1;
          applyFragmentsVisibility(section, stepIdx);
          postSessionState({
            slideId: presentSlides?.[idx]?.id || '',
            slideIndex: idx,
            stepIdx,
            stepParagraphs,
          });
          return;
        }
      }
      if (mode === 'cards') {
        if (stepIdx > 0) {
          stepIdx -= 1;
          applyCardsVisibility(section, stepIdx);
          postSessionState({
            slideId: presentSlides?.[idx]?.id || '',
            slideIndex: idx,
            stepIdx,
            stepParagraphs,
          });
          return;
        }
      }
      if (mode === 'chart') {
        if (stepIdx > 0) {
          stepIdx -= 1;
          applyChartVisibility(section, stepIdx);
          postSessionState({
            slideId: presentSlides?.[idx]?.id || '',
            slideIndex: idx,
            stepIdx,
            stepParagraphs,
          });
          return;
        }
      }
    }
    show(idx - 1);
  };

  const isTypingTarget = (t) => {
    const el = t && t.nodeType === 1 ? t : null;
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      tag === 'button'
    )
      return true;
    if (el.isContentEditable) return true;
    return false;
  };

  const onKeyDown = (e) => {
    // Never hijack keys while the user is typing in an input/textarea (prevents "spacebar doesn't work" bugs).
    if (isTypingTarget(e.target)) return;
    if (
      e.key === 'ArrowRight' ||
      e.key === ' ' ||
      e.key === 'PageDown'
    ) {
      e.preventDefault();
      next();
    }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      prev();
    }
    if (e.key === 'Home') {
      e.preventDefault();
      show(0);
    }
    if (e.key === 'End') {
      e.preventDefault();
      show(slides.length - 1);
    }
    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        goToEditor();
      }
    }
  };

  document.addEventListener('keydown', onKeyDown);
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
      onNext: () => next(),
      onPrev: () => prev(),
      onGoto: (slideIndex) => show(Number(slideIndex ?? idx)),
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
        refreshDeck().catch(() => {});
      },
    });
    sessionId = sess?.sessionId || null;
    sessionPresId = id;
    closeSessionEvents = sess?.close || null;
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
          const current = presentSlides?.[idx];
          if (!current) return;
          postSessionState({
            slideId: current.id,
            slideIndex: idx,
            stepIdx,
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
  try {
    const srcLang =
      activeLang ||
      (pres?.i18n?.active === 'nl' || pres?.i18n?.active === 'en-GB'
        ? pres.i18n.active
        : pres?.i18n?.dominant === 'nl' || pres?.i18n?.dominant === 'en-GB'
        ? pres.i18n.dominant
        : null) ||
      null;
    const other = srcLang === 'en-GB' ? 'nl' : srcLang === 'nl' ? 'en-GB' : null;
    const prog = pres?.i18n?.progress && typeof pres.i18n.progress === 'object'
      ? pres.i18n.progress
      : null;
    const missing =
      other === 'en-GB' ? prog?.missingNlToEnGb : other === 'nl' ? prog?.missingEnGbToNl : null;
    const hasOther =
      !!other &&
      pres?.i18n?.versions &&
      typeof pres.i18n.versions === 'object' &&
      !!pres.i18n.versions?.[other];
    const needs =
      !!other &&
      (!hasOther || (typeof missing === 'number' && missing > 0));
    if (needs && srcLang) {
      translatePill.style.display = '';
      translatePill.textContent =
        other === 'nl'
          ? 'Vertalen (NL)…'
          : 'Translating (EN)…';
      api(`/api/presentations/${id}/translate`, {
        method: 'POST',
        body: JSON.stringify({
          from: srcLang,
          to: other,
          fillMissing: true,
          overwrite: false,
        }),
      })
        .then((resp) => {
          const updated = resp?.presentation;
          if (updated?.i18n) pres.i18n = updated.i18n;
          translatePill.textContent =
            other === 'nl' ? 'NL klaar' : 'EN ready';
          setTimeout(() => {
            translatePill.style.display = 'none';
          }, 1400);
        })
        .catch(() => {
          translatePill.style.display = 'none';
        });
    }
  } catch {
    // ignore
  }

  show(idx);

  // Let the SPA router unmount this view cleanly (pushState navigation doesn't fire popstate).
  return () => {
    animator.cancel();
    try {
      const section = slides?.[idx];
      if (section) pauseVideoEmbeds(section);
    } catch {}
    cleanupSlideRuntimes(stage);
    try {
      stage.innerHTML = '';
    } catch {}
    document.removeEventListener('keydown', onKeyDown);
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
