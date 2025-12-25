import { t } from '../../../lib/ui-i18n.js';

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
  const title = h('h2', {
    text: t('editor.deckSettings.title', 'Deck settings'),
  });
  const closeBtn = h('button', {
    class: 'btn btn-secondary',
    text: t('common.close', 'Close'),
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

  // Deck-level language hint (used for public/export `<html lang>`).
  const allowedLangs = new Set(['nl', 'en-GB']);
  const presLang =
    allowedLangs.has(String(pres?.lang || '').trim())
      ? String(pres.lang).trim()
      : 'nl';
  pres.lang = presLang;

  // Deck description (used for public meta description + integrations)
  if (typeof pres.description !== 'string') pres.description = '';

  const qaRow = h('label', {
    class: 'row is-start editor-callout',
  });
  const qaCb = h('input', { type: 'checkbox' });
  qaCb.checked = pres.settings.qaEnabled !== false;
  const qaText = h('div', { class: 'stack is-gap-xs' }, [
    h('div', {
      class: 'field-label',
      text: t('editor.deckSettings.qa.title', 'Enable Q&A'),
    }),
    h('div', {
      class: 'help',
      text: t(
        'editor.deckSettings.qa.help',
        'When disabled, Q&A is hidden in follow-along (participants can’t ask questions).'
      ),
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
      text: t(
        'editor.deckSettings.steps.title',
        'Steps (reveal content step-by-step)'
      ),
    }),
    h('div', {
      class: 'help',
      text: t(
        'editor.deckSettings.steps.help',
        'While presenting you can use ←/→ or space to step through content before going to the next slide.'
      ),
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
    text: t(
      'editor.deckSettings.transitions.title',
      'Presenter transition (slide → slide)'
    ),
  });
  const transHelp = h('div', {
    class: 'help',
    text: t(
      'editor.deckSettings.transitions.help',
      'Presenter only. Editor and follow-along remain static by default.'
    ),
  });
  const transSel = h('select', { class: 'form-input' });
  transSel.append(
    h('option', { value: 'none', text: t('common.none', 'None') }),
    h('option', { value: 'fade', text: t('editor.transitions.fade', 'Fade') }),
    h('option', { value: 'slide', text: t('editor.transitions.slide', 'Slide') }),
    h('option', { value: 'push', text: t('editor.transitions.push', 'Push') }),
    h('option', { value: 'cube', text: t('editor.transitions.cube', '3D (Cube)') })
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

  const langWrap = h('div', { class: 'stack editor-callout' });
  const langLabel = h('div', {
    class: 'field-label',
    text: t(
      'editor.deckSettings.lang.title',
      'Document language'
    ),
  });
  const langHelp = h('div', {
    class: 'help',
    text: t(
      'editor.deckSettings.lang.help',
      'Used for public sharing and exports (HTML lang attribute).'
    ),
  });
  const langSel = h('select', { class: 'form-input' });
  langSel.append(
    h('option', { value: 'nl', text: 'Nederlands (nl)' }),
    h('option', { value: 'en-GB', text: 'English (en-GB)' })
  );
  langSel.value = presLang;
  langSel.addEventListener('change', () => {
    const v = String(langSel.value || '').trim();
    pres.lang = allowedLangs.has(v) ? v : 'nl';
    markDirty?.();
    requestSave?.();
  });
  langWrap.append(langLabel, langSel, langHelp);

  const descWrap = h('div', { class: 'stack editor-callout' });
  const descLabel = h('div', {
    class: 'field-label',
    text: t(
      'editor.deckSettings.description.title',
      'Description'
    ),
  });
  const descHelp = h('div', {
    class: 'help',
    text: t(
      'editor.deckSettings.description.help',
      'Used as the public meta description when published. Keep it short (two sentences).'
    ),
  });
  const descTa = h('textarea', {
    class: 'form-input',
    style: 'min-height:96px;',
    placeholder: t(
      'editor.deckSettings.description.placeholder',
      'A short, two-sentence description of this presentation…'
    ),
    value: String(pres.description || ''),
  });
  const descStatus = h('div', { class: 'help', text: '' });
  const syncDescStatus = () => {
    const v = String(descTa.value || '');
    const n = v.length;
    const max = 600;
    descStatus.textContent =
      n > max
        ? t(
            'editor.deckSettings.description.tooLong',
            'Too long ({n}/{max}). Please shorten.',
            { n: String(n), max: String(max) }
          )
        : t(
            'editor.deckSettings.description.count',
            '{n}/{max} characters',
            { n: String(n), max: String(max) }
          );
  };
  syncDescStatus();
  descTa.addEventListener('input', () => {
    pres.description = String(descTa.value || '');
    markDirty?.();
    syncDescStatus();
  });
  descTa.addEventListener('blur', () => {
    // Persist ASAP so publishing/share flows can rely on it.
    requestSave?.();
  });
  descWrap.append(descLabel, descTa, descHelp, descStatus);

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

  modal.append(header, qaRow, stepRow, transWrap, langWrap, descWrap);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}


