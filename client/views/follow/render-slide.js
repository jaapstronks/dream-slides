import { activateVideoEmbeds, mountSlideInto } from '../../lib/slide-render.js';
import { slideByIdOrIndex } from './slides.js';
import {
  applyCardsVisibility,
  applyChartVisibility,
  applyFragmentsVisibility,
  applyImageZoomStep,
  getStepMode,
} from '../presenter/step.js';

export function renderFollowSlide({
  pres,
  theme,
  slideWrap,
  interactionWrap,
  capabilities,
  statusEl,
  lastSlideId,
  lastSlideIndex,
  lastStepIdx,
  lastStepParagraphs,
} = {}) {
  if (!pres) return;
  const { slide, idx } = slideByIdOrIndex(pres, {
    slideId: lastSlideId,
    slideIndex: lastSlideIndex,
  });

  // Always show a stable "slide counter" in the top-right, even when the slide
  // itself is replaced by an interaction UI.
  if (statusEl) statusEl.textContent = `${idx + 1} / ${(pres.slides || []).length}`;

  // When a dominant interaction is active, hide the slide and show the interaction UI.
  if (capabilities?.interaction) {
    if (slideWrap) slideWrap.style.display = 'none';
    if (interactionWrap) interactionWrap.style.display = '';
    return;
  }
  if (slideWrap) slideWrap.style.display = '';
  if (interactionWrap) interactionWrap.style.display = 'none';

  if (!slide) return;
  const el = mountSlideInto(slideWrap, slide, { mode: 'follow', theme });

  // Apply presenter step state (if enabled) so follow-along matches "Tekst stap voor stap".
  try {
    if (!lastStepParagraphs) {
      applyFragmentsVisibility(el, Number.POSITIVE_INFINITY);
      applyCardsVisibility(el, Number.POSITIVE_INFINITY);
      applyChartVisibility(el, Number.POSITIVE_INFINITY);
      applyImageZoomStep(el, 0); // Reset zoom
    } else {
      const mode = getStepMode(el);
      if (!mode) {
        applyFragmentsVisibility(el, Number.POSITIVE_INFINITY);
        applyCardsVisibility(el, Number.POSITIVE_INFINITY);
        applyChartVisibility(el, Number.POSITIVE_INFINITY);
        applyImageZoomStep(el, 0);
      } else if (mode === 'image-zoom') {
        applyFragmentsVisibility(el, Number.POSITIVE_INFINITY);
        applyCardsVisibility(el, Number.POSITIVE_INFINITY);
        applyChartVisibility(el, Number.POSITIVE_INFINITY);
        applyImageZoomStep(el, Math.max(0, Number(lastStepIdx || 0) || 0));
      } else if (mode === 'body') {
        applyCardsVisibility(el, Number.POSITIVE_INFINITY);
        applyChartVisibility(el, Number.POSITIVE_INFINITY);
        applyImageZoomStep(el, 0);
        applyFragmentsVisibility(el, Math.max(0, Number(lastStepIdx || 0) || 0));
      } else if (mode === 'cards') {
        applyFragmentsVisibility(el, Number.POSITIVE_INFINITY);
        applyChartVisibility(el, Number.POSITIVE_INFINITY);
        applyImageZoomStep(el, 0);
        applyCardsVisibility(el, Math.max(0, Number(lastStepIdx || 0) || 0));
      } else if (mode === 'chart') {
        applyFragmentsVisibility(el, Number.POSITIVE_INFINITY);
        applyCardsVisibility(el, Number.POSITIVE_INFINITY);
        applyImageZoomStep(el, 0);
        applyChartVisibility(el, Math.max(0, Number(lastStepIdx || 0) || 0));
      }
    }
  } catch {
    // ignore
  }

  // The follow-along view renders only the current slide, so it's safe to
  // enable autoplay when the slide becomes visible.
  activateVideoEmbeds(slideWrap);
}


