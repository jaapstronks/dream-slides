// Presenter-only animations (e.g. payoff logo pop-in, quote typewriter).

export function createPresenterAnimator() {
  const prefersReducedMotion = () =>
    !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  let animToken = 0;
  let cancelActiveTyping = null;

  const typewriterMsPerChar = () => {
    // Debug helper: allow slowing down the typewriter via URL param.
    // Example: `?typewriterMsPerChar=250`
    try {
      const raw = globalThis.location?.search
        ? new URLSearchParams(globalThis.location.search).get(
            'typewriterMsPerChar'
          )
        : null;
      const n = raw == null ? NaN : Number(raw);
      // Official default: slightly slower than before for readability.
      if (!Number.isFinite(n)) return 24;
      // Clamp so we don't accidentally freeze animations.
      return Math.max(1, Math.min(2000, n));
    } catch {
      return 24;
    }
  };

  const ensureTypewriterText = (el) => {
    if (!el) return '';
    const existing = el.dataset.typewriterFulltext;
    if (typeof existing === 'string') return existing;
    // IMPORTANT:
    // `textContent` on a container element includes template/newline indentation whitespace
    // from the HTML source. During the typewriter animation we enable `white-space: pre-wrap`,
    // which would otherwise render that leading whitespace as a visible top gap + indentation.
    const t = (el.textContent || '').trim();
    el.dataset.typewriterFulltext = t;
    return t;
  };

  const waitForSlideEnter = (section, token) =>
    new Promise((resolve) => {
      if (!section || token !== animToken) return resolve();
      // If motion is reduced, skip waiting (transitions may still exist, but user preference wins).
      if (prefersReducedMotion()) return resolve();

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        section.removeEventListener('transitionend', onEnd);
        clearTimeout(tid);
        resolve();
      };
      const onEnd = (e) => {
        if (token !== animToken) return finish();
        if (e.target !== section) return;
        if (e.propertyName !== 'opacity' && e.propertyName !== 'transform')
          return;
        finish();
      };

      section.addEventListener('transitionend', onEnd);
      // Fallback in case transitionend doesn't fire (e.g. display changes, browser quirks).
      const tid = setTimeout(finish, 280);
    });

  const startTypewriter = (el, token) => {
    if (!el || token !== animToken) return () => {};
    const full = ensureTypewriterText(el);
    el.textContent = '';

    if (!full) return () => {};
    if (prefersReducedMotion()) {
      el.textContent = full;
      return () => {};
    }

    el.classList.add('is-typewriting');
    const msPerChar = typewriterMsPerChar(); // default ~7s for a 400-char quote
    const startAt = performance.now();
    let cancelled = false;
    let lastLen = 0;

    const tick = (now) => {
      if (cancelled || token !== animToken) return;
      const nextLen = Math.min(
        full.length,
        Math.floor((now - startAt) / msPerChar)
      );
      if (nextLen !== lastLen) {
        el.textContent = full.slice(0, nextLen);
        lastLen = nextLen;
      }
      if (nextLen < full.length) requestAnimationFrame(tick);
      else el.classList.remove('is-typewriting');
    };

    requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      try {
        el.classList.remove('is-typewriting');
      } catch {}
    };
  };

  const runSlideAnimations = (section) => {
    animToken += 1;
    const token = animToken;
    if (typeof cancelActiveTyping === 'function') cancelActiveTyping();
    cancelActiveTyping = null;

    if (!section) return;

    // Payoff slide: logo pop-in after transition
    const payoffLogo = section.querySelector('.slide-payoff .payoff-logo');
    if (payoffLogo) {
      // Reset classes to allow replay when revisiting the slide.
      payoffLogo.classList.remove('is-payoff-anim');
      payoffLogo.classList.remove('is-payoff-pre');

      if (prefersReducedMotion()) {
        payoffLogo.classList.remove('is-payoff-pre');
        payoffLogo.classList.remove('is-payoff-anim');
      } else {
        // Hide during slide-in transition.
        payoffLogo.classList.add('is-payoff-pre');
        waitForSlideEnter(section, token).then(() => {
          if (token !== animToken) return;
          // Wait a beat after the slide transition, then animate in.
          const delayMs = 220;
          setTimeout(() => {
            if (token !== animToken) return;
            payoffLogo.classList.remove('is-payoff-pre');
            // Re-trigger animation reliably.
            // eslint-disable-next-line no-unused-expressions
            payoffLogo.offsetHeight;
            payoffLogo.classList.add('is-payoff-anim');
          }, delayMs);
        });
      }
    }

    const quoteEl = section.querySelector('.slide-quote .quote-text');
    if (!quoteEl) return;

    // Hide quote during the slide-in transition, then type it out.
    ensureTypewriterText(quoteEl);
    quoteEl.textContent = '';

    waitForSlideEnter(section, token).then(() => {
      if (token !== animToken) return;
      cancelActiveTyping = startTypewriter(quoteEl, token);
    });
  };

  const cancel = () => {
    animToken += 1;
    if (typeof cancelActiveTyping === 'function') cancelActiveTyping();
    cancelActiveTyping = null;
  };

  return { runSlideAnimations, cancel };
}


