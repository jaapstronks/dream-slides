function prefersReducedMotion() {
  try {
    return !!(
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)')?.matches
    );
  } catch {
    return false;
  }
}

function retriggerCssAnimation(el, { preClass, animClass } = {}) {
  if (!el || !el.classList) return;
  const pre = String(preClass || '').trim();
  const anim = String(animClass || '').trim();
  if (!pre || !anim) return;

  // Reset
  el.classList.remove(anim);
  el.classList.add(pre);

  // Force a reflow so the browser acknowledges the class change.
  // eslint-disable-next-line no-unused-expressions
  el.offsetWidth;

  // Trigger animation class
  el.classList.remove(pre);
  el.classList.add(anim);
}

export function createPresenterAnimator() {
  let raf = null;

  const cancel = () => {
    if (raf) {
      try {
        cancelAnimationFrame(raf);
      } catch {}
    }
    raf = null;
  };

  const runSlideAnimations = (slideSectionEl) => {
    if (prefersReducedMotion()) return;
    if (!slideSectionEl?.querySelectorAll) return;

    // Cancel any pending run; we only animate the currently shown slide.
    cancel();

    // Today we only have one explicit "presenter-only" animation:
    // payoff-slide logo zoom-in (CSS classes defined in slides CSS).
    const payoffLogos = Array.from(
      slideSectionEl.querySelectorAll('.payoff-logo')
    );
    if (!payoffLogos.length) return;

    raf = requestAnimationFrame(() => {
      raf = null;
      for (const el of payoffLogos) {
        retriggerCssAnimation(el, {
          preClass: 'is-payoff-pre',
          animClass: 'is-payoff-anim',
        });
      }
    });
  };

  return { runSlideAnimations, cancel };
}

