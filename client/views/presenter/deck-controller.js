export function filterPresentSlides(presentation) {
  return (presentation?.slides || []).filter(
    (s) =>
      !(
        s?.type === 'follow-invite-slide' &&
        s?.content &&
        typeof s.content === 'object' &&
        s.content.enabled === false
      )
  );
}

export function normalizeNotesStrings(presentation) {
  // Back-compat: notes are optional; normalize to empty string
  for (const s of presentation?.slides || []) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }
}

export function createPresenterDeckController({
  h,
  api,
  presentationId,
  langQs = '',
  stage,
  theme,
  renderSlideElement,
  cleanupSlideRuntimes,
  animator,
  pauseVideoEmbeds,
  activateVideoEmbeds,
  step,
  progressText,
  progressFill,
  onEdgeHint,
  onPostState,
  getSessionReady,
  getFollowCodes,
  getStepParagraphs,
  setStepParagraphs,
} = {}) {
  let pres = null;
  let presentSlides = [];
  let slides = [];
  let idx = 0;
  let stepIdx = 0;
  let cubeTransitionCancel = null;

  const clamp = (n) => Math.max(0, Math.min(slides.length - 1, n));

  const getStageWrap = () => {
    try {
      return stage?.closest?.('.deck-stage') || null;
    } catch {
      return null;
    }
  };

  const syncSlidePositionClasses = (activeIdx) => {
    slides.forEach((s, j) => {
      s.classList.toggle('is-active', j === activeIdx);
      s.classList.toggle('is-prev', j === activeIdx - 1);
      s.classList.toggle('is-next', j === activeIdx + 1);
      s.classList.toggle('is-before', j < activeIdx);
      s.classList.toggle('is-after', j > activeIdx);
      s.classList.toggle('is-far', Math.abs(j - activeIdx) > 1);
    });
  };

  const mountSlides = () => {
    cleanupSlideRuntimes(stage);
    stage.innerHTML = '';
    slides = presentSlides.map((s) => {
      const section = h('section', {
        class: 'deck-slide',
        'data-slide-id': s.id,
      });
      
      // Pass follow codes for follow-invite slides during presentations
      const renderOptions = { theme, mode: 'present' };
      // Also pass `presentationId` so slides can render follow URLs/QR codes.
      renderOptions.presentationId = presentationId;
      if (
        s?.type === 'follow-invite-slide' ||
        s?.type === 'poll-slide' ||
        s?.type === 'feedback-slide'
      ) {
        const followCodes = getFollowCodes?.();
        if (followCodes) {
          renderOptions.followCodes = followCodes;
        }
      }
      
      section.append(renderSlideElement(s, renderOptions));
      return section;
    });
    for (const s of slides) stage.append(s);
  };

  const applyStepToSection = (section) => {
    const stepParagraphsVal = !!getStepParagraphs?.();
    const mode = step.getStepMode(section);
    if (!stepParagraphsVal || !mode) {
      stepIdx = Number.POSITIVE_INFINITY;
      step.applyFragmentsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyCardsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyChartVisibility(section, Number.POSITIVE_INFINITY);
      step.applyImageZoomStep(section, 0); // Reset zoom
      // Mark section as ready (CSS flash prevention uses this)
      section.classList.add('sb-steps-ready');
      return;
    }
    if (mode === 'image-zoom') {
      step.applyFragmentsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyCardsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyChartVisibility(section, Number.POSITIVE_INFINITY);
      step.applyImageZoomStep(section, stepIdx);
    } else if (mode === 'body') {
      step.applyCardsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyChartVisibility(section, Number.POSITIVE_INFINITY);
      step.applyImageZoomStep(section, 0);
      step.applyFragmentsVisibility(section, stepIdx);
    } else if (mode === 'cards') {
      step.applyFragmentsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyChartVisibility(section, Number.POSITIVE_INFINITY);
      step.applyImageZoomStep(section, 0);
      step.applyCardsVisibility(section, stepIdx);
    } else if (mode === 'chart') {
      step.applyFragmentsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyCardsVisibility(section, Number.POSITIVE_INFINITY);
      step.applyImageZoomStep(section, 0);
      step.applyChartVisibility(section, stepIdx);
    }
    // Mark section as ready (CSS flash prevention uses this)
    section.classList.add('sb-steps-ready');
  };

  const syncProgressUi = () => {
    if (progressText)
      progressText.textContent = `${idx + 1} / ${slides.length}`;
    if (progressFill) {
      progressFill.style.width = slides.length
        ? `${((idx + 1) / slides.length) * 100}%`
        : '0%';
    }
  };

  const post = () => {
    const current = presentSlides?.[idx];
    if (!current) return;
    if (!getSessionReady?.()) return;
    onPostState?.({
      slideId: current.id,
      slideIndex: idx,
      stepIdx,
      stepParagraphs: !!getStepParagraphs?.(),
    });
  };

  const show = (i) => {
    const prevSection = slides?.[idx] || null;
    const nextIdx = clamp(i);
    const stageWrap = getStageWrap();
    const preset = String(stageWrap?.dataset?.slideTransition || '').trim();

    // Special case: cube transition needs a two-phase state so faces align like a cube,
    // instead of instantly switching which slide is "active".
    if (preset === 'cube' && nextIdx !== idx && stageWrap) {
      // Cancel any in-flight cube transition.
      if (typeof cubeTransitionCancel === 'function') {
        try {
          cubeTransitionCancel();
        } catch {
          // ignore
        }
      }
      cubeTransitionCancel = null;

      const dir = nextIdx > idx ? 'next' : 'prev';
      stageWrap.dataset.cubeDir = dir;
      stageWrap.dataset.cubePhase = 'prep';
      stageWrap.classList.add('is-cube-animating');

      // Prep classes based on the current slide index (outgoing is active; incoming is neighbor).
      syncSlidePositionClasses(idx);

      const incoming =
        dir === 'next' ? slides[idx + 1] : slides[idx - 1];
      const outgoing = slides[idx] || null;

      // Force style flush so moving to "go" reliably triggers transitions.
      // eslint-disable-next-line no-unused-expressions
      stageWrap.offsetWidth;

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        stageWrap.classList.remove('is-cube-animating');
        delete stageWrap.dataset.cubePhase;
        delete stageWrap.dataset.cubeDir;
        idx = nextIdx;
        syncSlidePositionClasses(idx);
        syncProgressUi();

        // Reset stepping when a new slide is shown.
        stepIdx = 0;
        const section = slides[idx];
        applyStepToSection(section);
        animator.runSlideAnimations(section);

        if (prevSection && prevSection !== section)
          pauseVideoEmbeds(prevSection);
        activateVideoEmbeds(section);

        post();
      };

      const onEnd = (e) => {
        // Only care about the main transform transition on either incoming/outgoing slide section.
        if (e?.propertyName !== 'transform') return;
        if (e?.target !== incoming && e?.target !== outgoing) return;
        finish();
      };

      stageWrap.addEventListener('transitionend', onEnd);
      const tid = setTimeout(() => finish(), 900);
      cubeTransitionCancel = () => {
        try {
          clearTimeout(tid);
        } catch {}
        try {
          stageWrap.removeEventListener('transitionend', onEnd);
        } catch {}
        try {
          stageWrap.classList.remove('is-cube-animating');
          delete stageWrap.dataset.cubePhase;
          delete stageWrap.dataset.cubeDir;
        } catch {}
      };

      requestAnimationFrame(() => {
        try {
          stageWrap.dataset.cubePhase = 'go';
        } catch {
          // ignore
        }
      });

      return;
    }

    idx = nextIdx;
    syncSlidePositionClasses(idx);
    syncProgressUi();

    // Reset stepping when a new slide is shown.
    stepIdx = 0;
    const section = slides[idx];
    applyStepToSection(section);

    animator.runSlideAnimations(section);

    // Video safety: make sure videos can't keep playing when their slide isn't active.
    // Also enables autoplay only when the slide becomes active.
    if (prevSection && prevSection !== section) pauseVideoEmbeds(prevSection);
    activateVideoEmbeds(section);

    post();
  };

  const showEdgeHint = (msg) => onEdgeHint?.(msg);

  const next = () => {
    const section = slides[idx];
    const stepParagraphsVal = !!getStepParagraphs?.();
    if (stepParagraphsVal) {
      const mode = step.getStepMode(section);
      if (mode === 'image-zoom') {
        // Image zoom: step 0 = full view, steps 1+ = zoom positions
        const zoomSteps = step.collectImageZoomSteps(section);
        // Total steps = zoomSteps.length + 1 (full view + each position)
        const totalSteps = zoomSteps.length + 1;
        if (stepIdx < totalSteps - 1) {
          stepIdx += 1;
          step.applyImageZoomStep(section, stepIdx);
          post();
          return;
        }
      }
      if (mode === 'body') {
        const frags = step.collectFragmentsForSlide(section);
        if (stepIdx < frags.length) {
          stepIdx += 1;
          step.applyFragmentsVisibility(section, stepIdx);
          post();
          return;
        }
      }
      if (mode === 'cards') {
        const cards = step.collectCardsForSlide(section);
        if (stepIdx < cards.length) {
          stepIdx += 1;
          step.applyCardsVisibility(section, stepIdx);
          post();
          return;
        }
      }
      if (mode === 'chart') {
        const frags = step.collectChartFragmentsForSlide(section);
        if (stepIdx < frags.length) {
          stepIdx += 1;
          step.applyChartVisibility(section, stepIdx);
          post();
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
    const stepParagraphsVal = !!getStepParagraphs?.();
    if (stepParagraphsVal) {
      const mode = step.getStepMode(section);
      if (mode === 'image-zoom' && stepIdx > 0) {
        stepIdx -= 1;
        step.applyImageZoomStep(section, stepIdx);
        post();
        return;
      }
      if (mode === 'body' && stepIdx > 0) {
        stepIdx -= 1;
        step.applyFragmentsVisibility(section, stepIdx);
        post();
        return;
      }
      if (mode === 'cards' && stepIdx > 0) {
        stepIdx -= 1;
        step.applyCardsVisibility(section, stepIdx);
        post();
        return;
      }
      if (mode === 'chart' && stepIdx > 0) {
        stepIdx -= 1;
        step.applyChartVisibility(section, stepIdx);
        post();
        return;
      }
    }
    show(idx - 1);
  };

  const setPresentation = (nextPres, { keepCurrentSlideId = '' } = {}) => {
    pres = nextPres;
    normalizeNotesStrings(pres);
    presentSlides = filterPresentSlides(pres);
    mountSlides();
    const nextIdx = keepCurrentSlideId
      ? presentSlides.findIndex((s) => s?.id === keepCurrentSlideId)
      : -1;
    idx = nextIdx >= 0 ? nextIdx : clamp(idx);
    show(idx);
  };

  const refreshDeck = async () => {
    const currentId = presentSlides?.[idx]?.id || '';
    try {
      const nextPres = await api(
        `/api/presentations/${presentationId}${langQs}`
      );
      normalizeNotesStrings(nextPres);
      pres = nextPres;
      presentSlides = filterPresentSlides(pres);
      mountSlides();
      const nextIdx = currentId
        ? presentSlides.findIndex((s) => s?.id === currentId)
        : -1;
      idx = nextIdx >= 0 ? nextIdx : clamp(idx);
      show(idx);
    } catch {
      // ignore
    }
  };

  const setStepModeEnabled = (enabled) => {
    const next = !!enabled;
    setStepParagraphs?.(next);
    // Re-apply to current slide: enabling starts at 0; disabling shows all.
    const section = slides?.[idx];
    if (!section) return;
    const mode = step.getStepMode(section);
    if (!next || !mode) {
      stepIdx = 0;
      applyStepToSection(section);
      post();
      return;
    }
    stepIdx = 0;
    applyStepToSection(section);
    post();
  };

  const getState = () => ({
    idx,
    stepIdx,
    slidesCount: slides.length,
    current: presentSlides?.[idx] || null,
    presentation: pres,
  });

  return {
    setPresentation,
    refreshDeck,
    show,
    next,
    prev,
    setStepModeEnabled,
    getState,
  };
}


