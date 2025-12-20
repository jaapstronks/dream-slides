export function openSlideTypeModal({
  h,
  root,
  pres,
  afterSlideId,
  openOverlayClosers,
  closeDrawer,
  renderSlideTypePicker,
} = {}) {
  closeDrawer?.();

  const slides = pres?.slides || [];
  const afterIdx =
    afterSlideId == null
      ? -1
      : slides.findIndex((s) => s?.id === afterSlideId);
  const a = afterIdx >= 0 ? afterIdx + 1 : 0;
  const b = Math.min(slides.length, a + 1);
  const locationText =
    afterSlideId == null
      ? 'Invoegen aan het begin'
      : b <= slides.length - 1
      ? `Invoegen tussen slide ${a} en ${b}`
      : `Invoegen na slide ${a}`;

  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });
  const header = h('div', {
    class: 'row spread',
    style: 'align-items:center',
  });
  const title = h('div', {
    class: 'slide-add-title',
    text: 'Slide invoegen',
  });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Sluiten',
    onclick: () => close(),
  });
  header.append(title, closeBtn);

  const hint = h('div', {
    class: 'help',
    text: locationText,
  });
  const body = h('div', { class: 'slide-add' });

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  const close = () => {
    try {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    } finally {
      openOverlayClosers?.delete(close);
    }
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  renderSlideTypePicker?.(body, {
    afterSlideId,
    onPicked: () => close(),
  });

  modal.append(header, hint, body);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}


