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
  pres.settings.stepParagraphs = !!pres.settings.stepParagraphs;
  pres.settings.transitions =
    pres.settings.transitions &&
    typeof pres.settings.transitions === 'object'
      ? pres.settings.transitions
      : {};
  const presetRaw = String(
    pres.settings.transitions.preset || ''
  ).trim();
  const allowedTransitionPresets = new Set([
    'none',
    'fade',
    'slide',
    'push',
    'cube',
  ]);
  const preset =
    allowedTransitionPresets.has(presetRaw) ? presetRaw : 'none';
  pres.settings.transitions.preset = preset;

  const qaRow = h('label', {
    class: 'row is-start editor-callout',
  });
  const qaCb = h('input', { type: 'checkbox' });
  qaCb.checked = pres.settings.qaEnabled !== false;
  const qaText = h('div', { class: 'stack is-gap-xs' }, [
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

  const stepRow = h('label', {
    class: 'row is-start editor-callout',
  });
  const stepCb = h('input', { type: 'checkbox' });
  stepCb.checked = !!pres.settings.stepParagraphs;
  const stepText = h('div', { class: 'stack is-gap-xs' }, [
    h('div', {
      class: 'field-label',
      text: 'Stappen (tekst stap voor stap)',
    }),
    h('div', {
      class: 'help',
      text: 'Bij presenteren kun je met ←/→ of spatie door tekst/elementen heen stappen voordat je naar de volgende slide gaat.',
    }),
  ]);
  stepRow.append(stepCb, stepText);
  stepCb.addEventListener('change', () => {
    pres.settings.stepParagraphs = !!stepCb.checked;
    markDirty?.();
    requestSave?.();
  });

  const transWrap = h('div', { class: 'stack editor-callout' });
  const transLabel = h('div', {
    class: 'field-label',
    text: 'Presenter overgang (slide → slide)',
  });
  const transHelp = h('div', {
    class: 'help',
    text: 'Alleen voor presenteren. Editor en follow-along blijven standaard statisch.',
  });
  const transSel = h('select', { class: 'form-input' });
  transSel.append(
    h('option', { value: 'none', text: 'Geen' }),
    h('option', { value: 'fade', text: 'Fade' }),
    h('option', { value: 'slide', text: 'Slide' }),
    h('option', { value: 'push', text: 'Push' }),
    h('option', { value: 'cube', text: '3D (Cube)' })
  );
  transSel.value = preset;
  transSel.addEventListener('change', () => {
    const v = String(transSel.value || '').trim();
    pres.settings.transitions.preset = allowedTransitionPresets.has(v)
      ? v
      : 'none';
    markDirty?.();
    requestSave?.();
  });
  transWrap.append(transLabel, transSel, transHelp);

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

  modal.append(header, qaRow, stepRow, transWrap);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}


