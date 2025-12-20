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
  const afterIdxFor = (id) =>
    id == null ? -1 : slides.findIndex((s) => s?.id === id);
  const locationTextFor = (id) => {
    const afterIdx = afterIdxFor(id);
    const a = afterIdx >= 0 ? afterIdx + 1 : 0;
    const b = Math.min(slides.length, a + 1);
    if (id == null) return 'Invoegen aan het begin';
    return b <= slides.length - 1
      ? `Invoegen tussen slide ${a} en ${b}`
      : `Invoegen na slide ${a}`;
  };
  const afterIdForSlideNumber = (n) => {
    const num = Number(n || 0) || 0;
    if (num <= 0) return null;
    if (!slides.length) return null;
    // If the number is higher than we have, insert at the end.
    const clamped = Math.min(slides.length, Math.floor(num));
    return slides[clamped - 1]?.id || null;
  };
  let insertAfterSlideId = afterSlideId ?? null;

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
    text: locationTextFor(insertAfterSlideId),
  });
  const body = h('div', { class: 'slide-add' });

  // Allow overriding insert position by slide number.
  const posWrap = h('div', {
    class: 'row',
    style:
      'gap:10px; align-items:flex-end; flex-wrap:wrap; margin-top:10px;',
  });
  const posField = h('div', { class: 'stack' });
  const posLabel = h('div', { class: 'field-label', text: 'Invoegen na slide' });
  const posInput = h('input', {
    class: 'form-input is-compact',
    type: 'number',
    min: '0',
    step: '1',
    inputmode: 'numeric',
    placeholder: 'Bijv. 3',
    value: (() => {
      const idx = afterIdxFor(insertAfterSlideId);
      return String(idx >= 0 ? idx + 1 : 0);
    })(),
  });
  const applyInsertNumber = () => {
    const n = Number(String(posInput.value || '').trim());
    insertAfterSlideId = afterIdForSlideNumber(n);
    hint.textContent = locationTextFor(insertAfterSlideId);
    renderSlideTypePicker?.(body, {
      afterSlideId: insertAfterSlideId,
      onPicked: () => close(),
    });
  };
  posInput.addEventListener('change', applyInsertNumber);
  posInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    applyInsertNumber();
  });
  posField.append(posLabel, posInput);
  const endBtn = h('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Aan einde',
    onclick: () => {
      if (!slides.length) return;
      posInput.value = String(slides.length);
      applyInsertNumber();
    },
  });
  if (!slides.length) {
    posInput.disabled = true;
    endBtn.disabled = true;
  }
  posWrap.append(posField, endBtn);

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
    afterSlideId: insertAfterSlideId,
    onPicked: () => close(),
  });

  modal.append(header, hint, posWrap, body);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}


