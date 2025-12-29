function isTypingTarget(t) {
  const el = t && t.nodeType === 1 ? t : null;
  if (!el) return false;
  const tag = (el.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button')
    return true;
  if (el.isContentEditable) return true;
  return false;
}

export function attachPresenterKeys({
  onNext,
  onPrev,
  onHome,
  onEnd,
  onToggleFullscreen,
  onEscape,
} = {}) {
  const onKeyDown = (e) => {
    // Never hijack keys while the user is typing in an input/textarea (prevents "spacebar doesn't work" bugs).
    if (isTypingTarget(e.target)) return;
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
      e.preventDefault();
      onNext?.();
    }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      onPrev?.();
    }
    if (e.key === 'Home') {
      e.preventDefault();
      onHome?.();
    }
    if (e.key === 'End') {
      e.preventDefault();
      onEnd?.();
    }
    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      onToggleFullscreen?.();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onEscape?.();
    }
  };

  document.addEventListener('keydown', onKeyDown);
  return () => {
    document.removeEventListener('keydown', onKeyDown);
  };
}













