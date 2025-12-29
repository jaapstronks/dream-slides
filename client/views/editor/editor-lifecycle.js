export function attachEditorLifecycle({
  saveManager,
  detachThumbScale,
} = {}) {
  const onBeforeUnload = (e) => {
    if (saveManager?.isDirty?.()) {
      e.preventDefault();
      e.returnValue = '';
    }
  };

  const onPopState = () => {
    saveManager?.cancelAutosave?.();
    detachThumbScale?.();
  };

  window.addEventListener('beforeunload', onBeforeUnload);
  window.addEventListener('popstate', onPopState);

  return () => {
    window.removeEventListener('beforeunload', onBeforeUnload);
    window.removeEventListener('popstate', onPopState);
  };
}













