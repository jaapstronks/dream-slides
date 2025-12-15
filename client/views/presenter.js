import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { renderSlideElement } from '../lib/slide-render.js';

export async function renderPresenter(
  root,
  id,
  { nav, user } = {}
) {
  const pres = await api(`/api/presentations/${id}`);
  // Back-compat: notes are optional; normalize to empty string
  for (const s of pres?.slides || []) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }
  const shell = h('div', { class: 'presenter-shell' });
  const top = h('div', { class: 'presenter-topbar' });
  const actions = h('div', { class: 'presenter-actions' });
  const LS_STEP_KEY = 'presenter.stepParagraphs';
  let sessionId = null;
  let sessionPresId = null;
  let controlEnabled = false;
  let eventsEs = null;
  let postingState = false;
  const notesBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Notes companion',
    disabled: true,
    onclick: () => {
      if (!sessionId) return;
      window.open(`/notes-join/${sessionId}`, '_blank');
    },
  });
  const copyJoinBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Kopieer link',
    disabled: true,
    onclick: async () => {
      if (!sessionId) return;
      const url = `${location.origin}/notes/${sessionId}`;
      try {
        await navigator.clipboard?.writeText?.(url);
      } catch {
        // Fallback
        prompt('Kopieer deze link:', url);
      }
    },
  });

  const getBodyEl = (section) =>
    section?.querySelector?.(
      '.slide-content .body, .slide-image-text .copy .body'
    ) || null;

  const collectCardsForSlide = (section) => {
    if (!section?.querySelectorAll) return [];
    const stack = Array.from(
      section.querySelectorAll(
        '.slide-card-stack .card-stack-row'
      )
    );
    if (stack.length) return stack;
    const iconCards = Array.from(
      section.querySelectorAll(
        '.slide-icon-card-grid .icon-card:not(.is-empty)'
      )
    );
    if (iconCards.length) return iconCards;
    return [];
  };

  const applyCardsVisibility = (section, shownCount) => {
    const cards = collectCardsForSlide(section);
    for (let i = 0; i < cards.length; i += 1) {
      cards[i].classList.toggle(
        'sb-step-hidden',
        i >= shownCount
      );
    }
  };

  const getStepMode = (section) => {
    // Prefer card stepping for card-based slides; otherwise step the body.
    const cards = collectCardsForSlide(section);
    if (cards.length) return 'cards';
    const body = getBodyEl(section);
    if (body) return 'body';
    return null;
  };
  const collectFragmentsForSlide = (section) => {
    const body = getBodyEl(section);
    if (!body) return [];

    const lis = Array.from(body.querySelectorAll('li'));
    const ps = Array.from(
      body.querySelectorAll('p')
    ).filter((p) => !p.closest('li'));
    // Order fragments as they appear in the DOM (important for mixed content).
    const all = [...lis, ...ps].sort((a, b) => {
      if (a === b) return 0;
      const pos = a.compareDocumentPosition(b);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
    return all.filter(
      (el) => (el.textContent || '').trim().length > 0
    );
  };
  const applyFragmentsVisibility = (
    section,
    shownCount
  ) => {
    const body = getBodyEl(section);
    if (!body) return;
    const frags = collectFragmentsForSlide(section);

    for (let i = 0; i < frags.length; i++) {
      frags[i].style.display = i < shownCount ? '' : 'none';
    }

    // Avoid blank space from empty lists when all items are hidden.
    const lists = Array.from(
      body.querySelectorAll('ul, ol')
    );
    for (const list of lists) {
      const anyVisible = Array.from(
        list.querySelectorAll('li')
      ).some((li) => li.style.display !== 'none');
      list.style.display = anyVisible ? '' : 'none';
    }
  };
  const syncFullscreenClass = () => {
    // Use a class as a reliable cross-browser hook for fullscreen styling.
    document.documentElement.classList.toggle(
      'is-fullscreen',
      !!document.fullscreenElement
    );
  };
  const goToEditor = () => {
    // Prefer SPA navigation; fallback to hard navigation (works even in a fresh tab).
    if (typeof nav === 'function') nav(`/app/${id}`);
    else location.href = `/app/${id}`;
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

  const prefersReducedMotion = () =>
    !!globalThis.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    )?.matches;

  // ---- Presenter-only animations (starting with quote slide)
  let animToken = 0;
  let cancelActiveTyping = null;

  const ensureTypewriterText = (el) => {
    if (!el) return '';
    const existing = el.dataset.typewriterFulltext;
    if (typeof existing === 'string') return existing;
    const t = el.textContent || '';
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
        if (
          e.propertyName !== 'opacity' &&
          e.propertyName !== 'transform'
        )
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
    const msPerChar = 18; // ~7s for a 400-char quote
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
      if (nextLen < full.length)
        requestAnimationFrame(tick);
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
    if (typeof cancelActiveTyping === 'function')
      cancelActiveTyping();
    cancelActiveTyping = null;

    if (!section) return;

    // Payoff slide: logo pop-in after transition
    const payoffLogo = section.querySelector(
      '.slide-payoff .payoff-logo'
    );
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

    const quoteEl = section.querySelector(
      '.slide-quote .quote-text'
    );
    if (!quoteEl) return;

    // Hide quote during the slide-in transition, then type it out.
    ensureTypewriterText(quoteEl);
    quoteEl.textContent = '';

    waitForSlideEnter(section, token).then(() => {
      if (token !== animToken) return;
      cancelActiveTyping = startTypewriter(quoteEl, token);
    });
  };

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
      return;
    }

    // enabling: start from 0
    stepIdx = 0;
    if (mode === 'body') {
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyFragmentsVisibility(section, 0);
    } else if (mode === 'cards') {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(section, 0);
    }
  });

  actions.append(
    // Notes companion + remote control
    notesBtn,
    copyJoinBtn,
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
  const stage = h('div', { class: 'deck-stage' });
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
  progress.append(progressText, progressBar);

  deck.append(stage);
  shell.append(top, deck, progress);
  root.append(shell);

  const slides = (pres.slides || []).map((s) => {
    const section = h('section', {
      class: 'deck-slide',
      'data-slide-id': s.id,
    });
    section.append(renderSlideElement(s));
    return section;
  });
  for (const s of slides) stage.append(s);

  const startUrl = new URL(location.href);
  const startSlideId =
    startUrl.searchParams.get('slideId') ||
    startUrl.searchParams.get('s') ||
    '';
  const startIdx = startSlideId
    ? (pres.slides || []).findIndex(
        (s) => s.id === startSlideId
      )
    : -1;

  let idx = startIdx >= 0 ? startIdx : 0;
  let stepIdx = 0;
  const clamp = (n) =>
    Math.max(0, Math.min(slides.length - 1, n));
  const show = (i) => {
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
    } else if (mode === 'body') {
      applyCardsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyFragmentsVisibility(section, 0);
    } else if (mode === 'cards') {
      applyFragmentsVisibility(
        section,
        Number.POSITIVE_INFINITY
      );
      applyCardsVisibility(section, 0);
    }

    runSlideAnimations(section);

    // Sync slide identity only (no step state)
    const current = pres.slides?.[idx];
    if (
      sessionId &&
      sessionPresId &&
      current &&
      !postingState
    ) {
      postingState = true;
      api(`/api/present-sessions/${sessionId}/state`, {
        method: 'POST',
        body: JSON.stringify({
          presentationId: sessionPresId,
          slideId: current.id,
          slideIndex: idx,
          updatedAt: Date.now(),
        }),
      })
        .catch(() => {})
        .finally(() => {
          postingState = false;
        });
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
          return;
        }
      }
      if (mode === 'cards') {
        const cards = collectCardsForSlide(section);
        if (stepIdx < cards.length) {
          stepIdx += 1;
          applyCardsVisibility(section, stepIdx);
          return;
        }
      }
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
          return;
        }
      }
      if (mode === 'cards') {
        if (stepIdx > 0) {
          stepIdx -= 1;
          applyCardsVisibility(section, stepIdx);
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
    const created = await api('/api/present-sessions', {
      method: 'POST',
      body: JSON.stringify({ presentationId: id }),
    });
    sessionId = created?.sessionId || null;
    sessionPresId = id;
    if (sessionId) {
      notesBtn.disabled = false;
      copyJoinBtn.disabled = false;
    }

    // Listen for remote control commands (optional)
    if (sessionId) {
      eventsEs = new EventSource(
        `/api/present-sessions/${sessionId}/events`
      );
      eventsEs.addEventListener('control', (ev) => {
        try {
          const data = JSON.parse(ev.data || '{}');
          const action = String(data?.action || '');
          // Match desktop keyboard behavior: respect step-through mode.
          if (action === 'next') next();
          else if (action === 'prev') prev();
          else if (action === 'goto')
            show(Number(data?.slideIndex ?? idx));
        } catch {
          // ignore
        }
      });
      eventsEs.addEventListener('controlEnabled', (ev) => {
        try {
          const data = JSON.parse(ev.data || '{}');
          controlEnabled = !!data?.controlEnabled;
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // Ignore: presenter works without notes session
  }

  show(idx);

  // Let the SPA router unmount this view cleanly (pushState navigation doesn't fire popstate).
  return () => {
    animToken += 1;
    if (typeof cancelActiveTyping === 'function')
      cancelActiveTyping();
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener(
      'fullscreenchange',
      syncFullscreenClass
    );
    document.documentElement.classList.remove(
      'is-fullscreen'
    );
    if (eventsEs) {
      try {
        eventsEs.close();
      } catch {}
      eventsEs = null;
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
