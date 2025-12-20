export function openSettingsModal({
  h,
  root,
  pres,
  openOverlayClosers,
  markDirty,
  requestSave,
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });

  const header = h('div', {
    class: 'row spread',
    style: 'align-items:center',
  });
  const title = h('h2', { text: 'Instellingen' });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Sluiten',
    onclick: () => close(),
  });
  header.append(title, closeBtn);

  // Normalize settings
  pres.settings =
    pres.settings && typeof pres.settings === 'object'
      ? pres.settings
      : {};

  const qaRow = h('label', {
    class: 'row',
    style:
      'gap:10px; align-items:flex-start; padding:10px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.16);',
  });
  const qaCb = h('input', { type: 'checkbox' });
  qaCb.checked = pres.settings.qaEnabled !== false;
  const qaText = h('div', { class: 'stack', style: 'gap:4px;' }, [
    h('div', { class: 'field-label', text: 'Q&A inschakelen' }),
    h('div', {
      class: 'help',
      text: 'Als dit uit staat wordt Q&A verborgen in follow-along (en kunnen deelnemers geen vragen stellen).',
    }),
  ]);
  qaRow.append(qaCb, qaText);

  qaCb.addEventListener('change', () => {
    pres.settings.qaEnabled = !!qaCb.checked;
    markDirty?.();
    // Persist ASAP so follow-along capability updates quickly.
    requestSave?.();
  });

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

  modal.append(header, qaRow);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}


