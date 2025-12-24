import { t } from '../../../lib/ui-i18n.js';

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
  });
  const title = h('h2', {
    text:
      mode === 'new'
        ? t('editor.titleModal.newTitle', 'Name your presentation')
        : t('editor.titleModal.editTitle', 'Edit title'),
  });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: t('common.close', 'Close'),
    onclick: () => close({ clearNew: true }),
  });
  header.append(title, closeBtn);

  const hint = h('div', {
    class: 'help modal-hint',
    text:
      mode === 'new'
        ? t(
            'editor.titleModal.newHint',
            'This helps you find the presentation later.'
          )
        : t(
            'editor.titleModal.editHint',
            'The title is saved automatically.'
          ),
  });

  const input = h('input', {
    class: 'form-input',
    value: pres.title,
    placeholder: t('editor.titleModal.placeholder', 'E.g. Annual plan 2026'),
    autocomplete: 'off',
    autofocus: true,
  });

  const status = h('div', {
    class: 'small modal-status',
    text: '',
  });

  const sync = () => {
    const v = String(input.value || '').trim();
    if (!v) {
      status.textContent = t(
        'editor.titleModal.required',
        'Please enter a title.'
      );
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
    : t('editor.titleModal.required', 'Please enter a title.');
  try {
    input.focus();
    input.select();
  } catch {
    // ignore
  }
}


