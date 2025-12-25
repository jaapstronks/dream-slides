import { t } from '../../../lib/ui-i18n.js';

export function openNewPresentationModal({
  h,
  api,
  root,
  nav,
  readLangMode,
  writeLangMode,
  getSupportedLangs,
  onImportJson,
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal modal-new-presentation' });
  const title = h('h2', { text: t('list.newPresentation.title', 'New presentation') });
  const help = h('div', {
    class: 'help modal-hint-lg',
    text: t(
      'list.newPresentation.help',
      'Choose a title and language. You’ll go straight to the editor in that language.'
    ),
  });

  const titleWrap = h('div', { class: 'stack is-field modal-input-narrow' });
  const titleLabel = h('div', { class: 'field-label', text: t('common.title', 'Title') });
  const input = h('input', {
    class: 'form-input',
    placeholder: t('list.newPresentation.titlePlaceholder', 'Title…'),
    value: '',
  });
  titleWrap.append(titleLabel, input);

  // Theme is chosen at creation time (no theme switching later).
  let themeId = 'ciiic';
  const themeWrap = h('div', {
    class: 'stack is-field modal-field-narrow',
  });
  const themeLabel = h('div', { class: 'field-label', text: t('common.theme', 'Theme') });
  const themeSelect = h('select', { class: 'form-input is-compact' });
  themeSelect.append(
    h('option', { value: 'ciiic', text: 'CIIIC' }),
    h('option', { value: 'clicknl', text: 'ClickNL' })
  );
  themeSelect.value = themeId;
  themeSelect.addEventListener('change', () => {
    themeId = String(themeSelect.value || 'ciiic') || 'ciiic';
  });
  themeWrap.append(themeLabel, themeSelect);
  // Populate from server so adding themes doesn't require UI changes.
  api('/api/themes')
    .then((resp) => {
      const themes = Array.isArray(resp?.themes) ? resp.themes : [];
      if (!themes.length) return;
      themeSelect.innerHTML = '';
      for (const t of themes) {
        const id = String(t?.id || '').trim();
        if (!id) continue;
        const label = String(t?.label || id).trim() || id;
        themeSelect.append(h('option', { value: id, text: label }));
      }
      // Keep current selection if still available; otherwise pick first.
      const wanted = String(themeId || '').trim();
      const hasWanted = Array.from(themeSelect.options).some(
        (o) => o.value === wanted
      );
      themeId = hasWanted
        ? wanted
        : String(themeSelect.options?.[0]?.value || 'ciiic') || 'ciiic';
      themeSelect.value = themeId;
    })
    .catch(() => {});

  const supportedList = Array.isArray(getSupportedLangs?.())
    ? getSupportedLangs()
    : ['nl', 'en-GB'];
  const supported = new Set(supportedList);
  let langMode = readLangMode();
  if (!supported.has(langMode)) {
    langMode = supported.has('nl')
      ? 'nl'
      : supported.has('en-GB')
      ? 'en-GB'
      : 'nl';
    writeLangMode(langMode);
  }
  const langWrap = h('div', {
    class: 'stack is-field modal-lang-fixed',
  });
  const langLabel = h('div', { class: 'field-label', text: t('common.language', 'Language') });
  const langSeg = h('div', {
    class: 'sb-segmented is-toggle',
  });
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () => {
      langMode = 'nl';
      writeLangMode(langMode);
      syncLangUi();
    },
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () => {
      langMode = 'en-GB';
      writeLangMode(langMode);
      syncLangUi();
    },
  });
  langSeg.append(btnNl, btnEn);
  langWrap.append(langLabel, langSeg);
  const syncLangUi = () => {
    btnNl.classList.toggle('is-active', langMode === 'nl');
    btnEn.classList.toggle('is-active', langMode === 'en-GB');
  };
  btnNl.hidden = !supported.has('nl');
  btnEn.hidden = !supported.has('en-GB');
  btnNl.disabled = !supported.has('nl');
  btnEn.disabled = !supported.has('en-GB');
  langWrap.style.display =
    supported.has('nl') && supported.has('en-GB') ? '' : 'none';
  syncLangUi();

  // Presenter transition preset (deck-level).
  let transitionsPreset = 'none';
  const transitionsWrap = h('div', {
    class: 'stack is-field modal-field-narrow',
  });
  const transitionsLabel = h('div', {
    class: 'field-label',
    text: t('editor.deckSettings.transitions.title', 'Presenter transition (slide → slide)'),
  });
  const transitionsSelect = h('select', { class: 'form-input is-compact' });
  // Lazy import so this modal stays dependency-light (no bundler).
  // Falls back to conservative defaults if import fails.
  const initTransitions = async () => {
    try {
      // `new-presentation.js` lives under `views/list/modals/`, so we need to go up 3 levels.
      const m = await import('../../../lib/presenter-transitions.js');
      transitionsSelect.innerHTML = '';
      for (const opt of m.PRESENTER_TRANSITION_PRESETS) {
        transitionsSelect.append(h('option', { value: opt.value, text: opt.label }));
      }
      transitionsPreset = m.normalizePresenterTransitionPreset(transitionsPreset);
      transitionsSelect.value = transitionsPreset;
      transitionsSelect.addEventListener('change', () => {
        transitionsPreset = m.normalizePresenterTransitionPreset(transitionsSelect.value);
        transitionsSelect.value = transitionsPreset;
      });
    } catch {
      transitionsSelect.innerHTML = '';
      transitionsSelect.append(
        h('option', { value: 'none', text: t('common.none', 'None') }),
        h('option', { value: 'fade', text: 'Fade' }),
        h('option', { value: 'slide', text: 'Slide' }),
        h('option', { value: 'push', text: 'Push' }),
        h('option', { value: 'cube', text: '3D (Cube)' })
      );
      transitionsPreset = 'none';
      transitionsSelect.value = transitionsPreset;
      transitionsSelect.addEventListener('change', () => {
        const v = String(transitionsSelect.value || '').trim();
        transitionsPreset =
          v === 'fade' || v === 'slide' || v === 'push' || v === 'cube'
            ? v
            : 'none';
        transitionsSelect.value = transitionsPreset;
      });
    }
  };
  initTransitions();
  transitionsWrap.append(transitionsLabel, transitionsSelect);

  // Step mode (deck-level). Default ON for new presentations.
  let stepParagraphs = true;
  const stepsWrap = h('div', {
    class: 'stack is-field modal-field-narrow',
  });
  const stepsLabel = h('div', {
    class: 'field-label',
    text: t('editor.deckSettings.steps.title', 'Steps (reveal content step-by-step)'),
  });
  const stepsHelp = h('div', {
    class: 'help',
    text: t(
      'editor.deckSettings.steps.help',
      'While presenting you can use ←/→ or space to step through content before going to the next slide.'
    ),
  });
  const stepsSeg = h('div', { class: 'sb-segmented is-toggle' });
  const btnStepsOff = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: t('common.off', 'Off'),
    onclick: () => {
      stepParagraphs = false;
      syncStepsUi();
    },
  });
  const btnStepsOn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: t('common.on', 'On'),
    onclick: () => {
      stepParagraphs = true;
      syncStepsUi();
    },
  });
  stepsSeg.append(btnStepsOff, btnStepsOn);
  const syncStepsUi = () => {
    btnStepsOff.classList.toggle('is-active', !stepParagraphs);
    btnStepsOn.classList.toggle('is-active', !!stepParagraphs);
    btnStepsOff.setAttribute('aria-pressed', stepParagraphs ? 'false' : 'true');
    btnStepsOn.setAttribute('aria-pressed', stepParagraphs ? 'true' : 'false');
  };
  syncStepsUi();
  stepsWrap.append(stepsLabel, stepsSeg, stepsHelp);

  const status = h('div', {
    class: 'help modal-status',
    text: '',
  });
  const otherOptions = h('div', {
    class: 'modal-other-options modal-input-narrow',
  });
  const otherOptionsLabel = h('div', {
    class: 'help modal-other-options-label',
    text: t('list.newPresentation.otherOptions', 'Other options'),
  });
  const btnImportJson = h('button', {
    class: 'btn btn-secondary is-compact',
    type: 'button',
    text: t('list.importJson', 'Import JSON'),
    onclick: () => {
      if (busy) return;
      if (typeof onImportJson === 'function') onImportJson();
    },
  });
  const importHelp = h('div', {
    class: 'help',
    text: t(
      'list.newPresentation.importJsonHelp',
      'Import a presentation from a .json file.'
    ),
  });
  otherOptions.append(otherOptionsLabel, btnImportJson, importHelp);
  const actions = h('div', {
    class: 'row is-end modal-actions',
  });

  let busy = false;
  let onKey = null;
  const close = () => {
    try {
      if (onKey) window.removeEventListener('keydown', onKey);
    } catch {
      // ignore
    }
    backdrop.remove();
  };
  const setBusy = (v) => {
    busy = v;
    btnCancel.disabled = busy;
    btnCreate.disabled = busy;
    btnImportJson.disabled = busy;
    input.disabled = busy;
    themeSelect.disabled = busy;
    transitionsSelect.disabled = busy;
    btnStepsOff.disabled = busy;
    btnStepsOn.disabled = busy;
    btnNl.disabled = busy;
    btnEn.disabled = busy;
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: t('common.cancel', 'Cancel'),
    onclick: () => {
      if (busy) return;
      close();
    },
  });
  const btnCreate = h('button', {
    class: 'btn btn-primary',
    text: t('common.create', 'Create'),
    onclick: async () => {
      const titleText = String(input.value || '').trim();
      if (!titleText) {
        status.textContent = t(
          'list.newPresentation.titleRequired',
          'Please enter a title.'
        );
        input.focus();
        return;
      }
      const lang = langMode === 'en-GB' ? 'en-GB' : 'nl';
      setBusy(true);
      status.textContent = t('list.newPresentation.creating', 'Creating…');
      try {
        const created = await api('/api/presentations', {
          method: 'POST',
          body: JSON.stringify({
            title: titleText,
            lang,
            theme: themeId,
            settings: {
              stepParagraphs: !!stepParagraphs,
              transitions: { preset: transitionsPreset },
            },
          }),
        });
        close();
        nav?.(`/app/${created.id}?lang=${encodeURIComponent(lang)}`);
      } catch (e) {
        status.textContent = String(e?.message || e);
        setBusy(false);
      }
    },
  });
  actions.append(btnCancel, btnCreate);

  modal.append(
    title,
    help,
    titleWrap,
    themeWrap,
    transitionsWrap,
    stepsWrap,
    langWrap,
    status
  );
  if (typeof onImportJson === 'function') modal.append(otherOptions);
  modal.append(actions);
  backdrop.append(modal);
  // Intentionally do NOT close on backdrop click: it's too easy to lose progress by accident.
  onKey = (e) => {
    if (e.key === 'Escape' && !busy) close();
    if (e.key === 'Enter' && !busy) btnCreate.click();
  };
  window.addEventListener('keydown', onKey);
  root.append(backdrop);
  input.focus();
}


