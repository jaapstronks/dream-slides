export function attachSlideListKeyNavigation({
  slideListEl,
  pres,
  getSlides,
  getSelectedSlideId,
  setSelectedSlideId,
  rerenderSlideList,
  rerenderEditor,
  rerenderPreview,
} = {}) {
  const selectSlideByIndex = (idx, { scroll = true } = {}) => {
    const slides =
      typeof getSlides === 'function' ? getSlides() : pres?.slides || [];
    if (!slides.length) return;
    const nextIdx = Math.max(0, Math.min(slides.length - 1, idx));
    const next = slides[nextIdx];
    if (!next) return;
    setSelectedSlideId?.(next.id);
    rerenderSlideList?.();
    rerenderEditor?.();
    rerenderPreview?.();
    if (scroll) {
      const active = slideListEl?.querySelector?.('.list-item.is-active');
      active?.scrollIntoView?.({ block: 'nearest' });
    }
  };

  const shouldIgnoreKeyEvent = (e) => {
    const el = e?.target;
    if (!el || typeof el !== 'object') return false;
    // Allow arrow navigation on the slide-insert "+" button (special case).
    if (el?.closest?.('.slide-insert-btn')) return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'BUTTON'
    )
      return true;
    if (el.isContentEditable) return true;
    return false;
  };

  const keyHandler = (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const activeEl = document.activeElement;
    const inList = activeEl && slideListEl?.contains?.(activeEl);

    // Default behavior (global): keep the existing "select slides" keyboard UX.
    if (!inList) {
      if (shouldIgnoreKeyEvent(e)) return;
      e.preventDefault();
      const slides =
        typeof getSlides === 'function' ? getSlides() : pres?.slides || [];
      const curIdx = slides.findIndex(
        (s) => s.id === getSelectedSlideId?.()
      );
      if (curIdx < 0) return;
      if (e.key === 'ArrowUp') selectSlideByIndex(curIdx - 1);
      if (e.key === 'ArrowDown') selectSlideByIndex(curIdx + 1);
      return;
    }

    // When focus is inside the list: include the "+" insert rows in the navigation.
    const currentNav =
      activeEl?.closest?.('.slide-item') ||
      activeEl?.closest?.('.slide-insert-btn');
    if (!currentNav) return;
    // Only hijack when navigating list items / insert buttons.
    if (
      !currentNav.classList?.contains?.('slide-item') &&
      !currentNav.classList?.contains?.('slide-insert-btn')
    )
      return;

    e.preventDefault();
    const nav = Array.from(
      slideListEl.querySelectorAll('.slide-item, .slide-insert-btn')
    );
    const cur = nav.indexOf(currentNav);
    if (cur < 0) return;
    const delta = e.key === 'ArrowUp' ? -1 : 1;
    const nextEl = nav[Math.max(0, Math.min(nav.length - 1, cur + delta))];
    if (!nextEl || nextEl === currentNav) return;

    // Focus insert button (selection remains on the current slide).
    if (nextEl.classList.contains('slide-insert-btn')) {
      nextEl.focus?.();
      nextEl.scrollIntoView?.({ block: 'nearest' });
      return;
    }

    // Focus slide item and select it.
    if (nextEl.classList.contains('slide-item')) {
      const sid = String(nextEl.dataset.slideId || '').trim();
      if (!sid) return;
      const slides =
        typeof getSlides === 'function' ? getSlides() : pres?.slides || [];
      const exists = slides.some((s) => String(s?.id || '') === sid);
      if (!exists) return;
      setSelectedSlideId?.(sid);
      rerenderSlideList?.();
      rerenderEditor?.();
      rerenderPreview?.();
      requestAnimationFrame(() => {
        const el = slideListEl.querySelector(
          `.list-item.slide-item[data-slide-id="${sid}"]`
        );
        el?.focus?.();
        el?.scrollIntoView?.({ block: 'nearest' });
      });
    }
  };

  window.addEventListener('keydown', keyHandler);
  const detach = () => window.removeEventListener('keydown', keyHandler);

  return { selectSlideByIndex, detach };
}




