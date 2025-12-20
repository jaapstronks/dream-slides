export function openTitleModal({
  h,
  root,
  pres,
  setTitle,
  openOverlayClosers,
  newTitleKey,
  mode = 'edit',
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });

  const header = h('div', {
    class: 'row spread',
    style: 'align-items:center',
  });
  const title = h('h2', {
    text:
      mode === 'new'
        ? 'Geef je presentatie een titel'
        : 'Titel wijzigen',
  });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Sluiten',
    onclick: () => close({ clearNew: true }),
  });
  header.append(title, closeBtn);

  const hint = h('div', {
    class: 'help',
    style: 'margin-bottom: 8px;',
    text:
      mode === 'new'
        ? 'Dit helpt je om later presentaties terug te vinden.'
        : 'De titel wordt automatisch opgeslagen.',
  });

  const input = h('input', {
    class: 'form-input',
    value: pres.title,
    placeholder: 'Bijv. Jaarplan 2026',
    autocomplete: 'off',
    autofocus: true,
  });

  const status = h('div', {
    class: 'small',
    style: 'min-height:18px; opacity:0.85; margin-top:8px;',
    text: '',
  });

  const sync = () => {
    const v = String(input.value || '').trim();
    if (!v) {
      status.textContent = 'Vul een titel in.';
      return;
    }
    status.textContent = '';
    setTitle(v);
  };
  input.addEventListener('input', sync);
  input.addEventListener('blur', () => {
    const v = String(input.value || '').trim();
    if (v) return;
    // Don't allow an empty title; restore the last saved title for clarity.
    input.value = pres.title || '';
    status.textContent = '';
  });

  const onKey = (e) => {
    if (e.key === 'Escape') close({ clearNew: true });
  };

  const close = ({ clearNew } = {}) => {
    try {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    } finally {
      openOverlayClosers?.delete(close);
      if (clearNew) {
        try {
          sessionStorage.removeItem(newTitleKey);
        } catch {
          // ignore
        }
      }
    }
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close({ clearNew: true });
  });

  modal.append(header, hint, input, status);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
  // Ensure status reflects current content, but don't force-save immediately.
  status.textContent = String(input.value || '').trim()
    ? ''
    : 'Vul een titel in.';
  try {
    input.focus();
    input.select();
  } catch {
    // ignore
  }
}


