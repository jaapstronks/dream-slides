import { t, getUiLocale } from '../../../lib/ui-i18n.js';
import { generatePresentationStreaming } from '../../../lib/ai-stream.js';
import { showLoadingModal } from '../../../lib/loading-modal.js';
import { getFeatures } from '../../../lib/features.js';

/**
 * Parse SSE events from a text chunk
 */
function parseSSEChunk(chunk) {
  const events = [];
  const lines = chunk.split('\n');
  let currentEvent = null;
  let currentData = '';

  for (const line of lines) {
    if (line.startsWith('event: ')) {
      currentEvent = line.slice(7).trim();
    } else if (line.startsWith('data: ')) {
      currentData = line.slice(6);
    } else if (line === '' && currentEvent && currentData) {
      try {
        events.push({ event: currentEvent, data: JSON.parse(currentData) });
      } catch {}
      currentEvent = null;
      currentData = '';
    }
  }
  return events;
}

export function openNewPresentationModal({
  h,
  api,
  root,
  nav,
  readLangMode,
  writeLangMode,
  getSupportedLangs,
} = {}) {
  const features = getFeatures() || {};
  const uiLang = getUiLocale() === 'nl' ? 'nl' : 'en';

  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal modal-new-presentation' });
  const title = h('h2', { text: t('list.newPresentation.title', 'New presentation') });

  // Mode selection: empty, paste-text, convert-file, import-json
  let mode = 'empty';
  const aiDisabled = !!features.disableAi;

  const modeWrap = h('div', { class: 'new-pres-mode-wrap' });
  const modeButtons = h('div', { class: 'new-pres-mode-buttons' });

  const makeModeBtnContent = (icon, label) => {
    const wrap = h('span', { class: 'new-pres-mode-btn-content' });
    wrap.append(
      h('span', { class: 'new-pres-mode-icon', text: icon }),
      h('span', { class: 'new-pres-mode-label', text: label })
    );
    return wrap;
  };

  const btnModeEmpty = h('button', {
    class: 'btn btn-secondary new-pres-mode-btn',
    type: 'button',
  });
  btnModeEmpty.append(makeModeBtnContent('📄', t('list.newPresentation.mode.empty', 'Empty')));

  const btnModePaste = h('button', {
    class: 'btn btn-secondary new-pres-mode-btn',
    type: 'button',
  });
  btnModePaste.append(makeModeBtnContent('✨', t('list.newPresentation.mode.pasteText', 'Paste text')));

  const btnModeConvert = h('button', {
    class: 'btn btn-secondary new-pres-mode-btn',
    type: 'button',
  });
  btnModeConvert.append(makeModeBtnContent('📊', t('list.newPresentation.mode.convertFile', 'Convert file')));

  const btnModeImport = h('button', {
    class: 'btn btn-secondary new-pres-mode-btn',
    type: 'button',
  });
  btnModeImport.append(makeModeBtnContent('📥', t('list.newPresentation.mode.importJson', 'Import JSON')));

  const btnModeNotion = h('button', {
    class: 'btn btn-secondary new-pres-mode-btn',
    type: 'button',
  });
  btnModeNotion.append(makeModeBtnContent('📘', t('list.newPresentation.mode.notion', 'Notion')));

  modeButtons.append(btnModeEmpty);
  if (!aiDisabled) modeButtons.append(btnModePaste, btnModeConvert);
  modeButtons.append(btnModeImport);
  // Notion button added dynamically if Notion is available
  modeWrap.append(modeButtons);

  // Check if Notion is available and show button
  api('/api/notion/status')
    .then((resp) => {
      if (resp?.enabled && !aiDisabled) {
        // Insert Notion button before Import JSON
        modeButtons.insertBefore(btnModeNotion, btnModeImport);
      }
    })
    .catch(() => {});

  // Conditional content areas
  const contentEmpty = h('div', { class: 'new-pres-content' });
  const contentPaste = h('div', { class: 'new-pres-content is-hidden' });
  const contentConvert = h('div', { class: 'new-pres-content is-hidden' });
  const contentNotion = h('div', { class: 'new-pres-content is-hidden' });
  const contentImport = h('div', { class: 'new-pres-content is-hidden' });

  // ===== SHARED: Theme selector =====
  let themeId = 'ciiic';
  const createThemeSelect = () => {
    const wrap = h('div', { class: 'stack is-field modal-field-narrow' });
    const label = h('div', { class: 'field-label', text: t('common.theme', 'Theme') });
    const select = h('select', { class: 'form-input is-compact' });
    select.append(
      h('option', { value: 'ciiic', text: 'CIIIC' }),
      h('option', { value: 'clicknl', text: 'ClickNL' })
    );
    select.value = themeId;
    select.addEventListener('change', () => {
      themeId = String(select.value || 'ciiic') || 'ciiic';
      // Sync all theme selects
      for (const sel of allThemeSelects) {
        if (sel !== select) sel.value = themeId;
      }
    });
    wrap.append(label, select);
    return { wrap, select };
  };
  const allThemeSelects = [];

  // Populate themes from server
  const populateThemes = (select) => {
    api('/api/themes')
      .then((resp) => {
        const themes = Array.isArray(resp?.themes) ? resp.themes : [];
        if (!themes.length) return;
        select.innerHTML = '';
        for (const theme of themes) {
          const id = String(theme?.id || '').trim();
          if (!id) continue;
          const label = String(theme?.label || id).trim() || id;
          select.append(h('option', { value: id, text: label }));
        }
        const wanted = String(themeId || '').trim();
        const hasWanted = Array.from(select.options).some((o) => o.value === wanted);
        themeId = hasWanted
          ? wanted
          : String(select.options?.[0]?.value || 'ciiic') || 'ciiic';
        select.value = themeId;
      })
      .catch(() => {});
  };

  // ===== SHARED: Language selector =====
  const supportedList = Array.isArray(getSupportedLangs?.())
    ? getSupportedLangs()
    : ['nl', 'en-GB'];
  const supported = new Set(supportedList);
  let langMode = readLangMode();
  if (!supported.has(langMode)) {
    langMode = supported.has('nl') ? 'nl' : supported.has('en-GB') ? 'en-GB' : 'nl';
    writeLangMode(langMode);
  }

  const createLangSelector = () => {
    const wrap = h('div', { class: 'stack is-field modal-lang-fixed' });
    const label = h('div', { class: 'field-label', text: t('common.language', 'Language') });
    const seg = h('div', { class: 'sb-segmented is-toggle' });
    const btnNl = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text: 'NL',
    });
    const btnEn = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text: 'EN',
    });
    const syncUi = () => {
      btnNl.classList.toggle('is-active', langMode === 'nl');
      btnEn.classList.toggle('is-active', langMode === 'en-GB');
    };
    btnNl.addEventListener('click', () => {
      langMode = 'nl';
      writeLangMode(langMode);
      syncUi();
      for (const sync of allLangSyncs) sync();
    });
    btnEn.addEventListener('click', () => {
      langMode = 'en-GB';
      writeLangMode(langMode);
      syncUi();
      for (const sync of allLangSyncs) sync();
    });
    seg.append(btnNl, btnEn);
    btnNl.hidden = !supported.has('nl');
    btnEn.hidden = !supported.has('en-GB');
    btnNl.disabled = !supported.has('nl');
    btnEn.disabled = !supported.has('en-GB');
    wrap.style.display = supported.has('nl') && supported.has('en-GB') ? '' : 'none';
    wrap.append(label, seg);
    syncUi();
    return { wrap, syncUi };
  };
  const allLangSyncs = [];

  // ===== EMPTY MODE =====
  const emptyTitleWrap = h('div', { class: 'stack is-field modal-input-narrow' });
  const emptyTitleLabel = h('div', { class: 'field-label', text: t('common.title', 'Title') });
  const emptyTitleInput = h('input', {
    class: 'form-input',
    placeholder: t('list.newPresentation.titlePlaceholder', 'Title…'),
  });
  emptyTitleWrap.append(emptyTitleLabel, emptyTitleInput);

  const emptyTheme = createThemeSelect();
  allThemeSelects.push(emptyTheme.select);
  populateThemes(emptyTheme.select);

  const emptyLang = createLangSelector();
  allLangSyncs.push(emptyLang.syncUi);

  contentEmpty.append(emptyTitleWrap, emptyTheme.wrap, emptyLang.wrap);

  // ===== PASTE TEXT MODE =====
  const pasteHelp = h('div', {
    class: 'help modal-hint',
    text: t(
      'list.aiWizard.help',
      'Paste your notes or any text. The wizard will turn it into a presentation automatically — you can edit everything afterwards.'
    ),
  });

  const pasteTextarea = h('textarea', {
    class: 'form-input form-textarea-lg',
    placeholder: t('list.newPresentation.pasteText.placeholder', 'Paste your notes here…'),
  });

  const pasteTheme = createThemeSelect();
  allThemeSelects.push(pasteTheme.select);
  populateThemes(pasteTheme.select);

  const pasteLang = createLangSelector();
  allLangSyncs.push(pasteLang.syncUi);

  contentPaste.append(pasteHelp, pasteTheme.wrap, pasteLang.wrap, pasteTextarea);

  // ===== NOTION IMPORT MODE =====
  const notionHelp = h('div', {
    class: 'help modal-hint',
    text: t(
      'list.newPresentation.notion.help',
      'Import a Notion page as a presentation. Images, tables, and text structure will be converted to appropriate slides.'
    ),
  });

  const notionUrlWrap = h('div', { class: 'stack is-field' });
  const notionUrlLabel = h('div', { class: 'field-label', text: t('list.newPresentation.notion.urlLabel', 'Notion page URL') });
  const notionUrlInput = h('input', {
    class: 'form-input',
    placeholder: t('list.newPresentation.notion.placeholder', 'Paste Notion page URL…'),
  });
  notionUrlWrap.append(notionUrlLabel, notionUrlInput);

  const notionTheme = createThemeSelect();
  allThemeSelects.push(notionTheme.select);
  populateThemes(notionTheme.select);

  contentNotion.append(notionHelp, notionUrlWrap, notionTheme.wrap);

  // ===== CONVERT FILE MODE =====
  let selectedConvertFile = null;
  const convertHelp = h('div', {
    class: 'help modal-hint',
    text: t(
      'list.fileConverter.help',
      'Upload a .pptx or .pdf file to convert it into a presentation. The converter will extract content and use AI to create appropriate slides.'
    ),
  });
  const convertFileWrap = h('div', { class: 'stack is-field' });
  const convertFileLabel = h('div', { class: 'field-label', text: t('list.fileConverter.file', 'File') });
  const convertFileInput = h('input', {
    type: 'file',
    accept: '.pptx,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf',
    class: 'form-input',
  });
  const convertFileInfo = h('div', { class: 'help', text: '' });
  convertFileInput.addEventListener('change', () => {
    const file = convertFileInput.files?.[0];
    if (file) {
      selectedConvertFile = file;
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      convertFileInfo.textContent = `${file.name} (${sizeMB} MB)`;
    } else {
      selectedConvertFile = null;
      convertFileInfo.textContent = '';
    }
  });
  convertFileWrap.append(convertFileLabel, convertFileInput, convertFileInfo);

  const convertTheme = createThemeSelect();
  allThemeSelects.push(convertTheme.select);
  populateThemes(convertTheme.select);

  contentConvert.append(convertHelp, convertFileWrap, convertTheme.wrap);

  // ===== IMPORT JSON MODE =====
  let selectedImportFile = null;
  const importHelp = h('div', {
    class: 'help modal-hint',
    text: t(
      'list.newPresentation.importJson.help',
      'Import a presentation from a previously exported .json file.'
    ),
  });
  const importFileWrap = h('div', { class: 'stack is-field' });
  const importFileLabel = h('div', { class: 'field-label', text: t('list.fileConverter.file', 'File') });
  const importFileInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'form-input',
  });
  const importFileInfo = h('div', { class: 'help', text: '' });
  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files?.[0];
    if (file) {
      selectedImportFile = file;
      importFileInfo.textContent = file.name;
    } else {
      selectedImportFile = null;
      importFileInfo.textContent = '';
    }
  });
  importFileWrap.append(importFileLabel, importFileInput, importFileInfo);

  contentImport.append(importHelp, importFileWrap);

  // ===== MODE SWITCHING =====
  const syncModeUi = () => {
    btnModeEmpty.classList.toggle('is-active', mode === 'empty');
    btnModePaste.classList.toggle('is-active', mode === 'paste-text');
    btnModeConvert.classList.toggle('is-active', mode === 'convert-file');
    btnModeNotion.classList.toggle('is-active', mode === 'notion');
    btnModeImport.classList.toggle('is-active', mode === 'import-json');

    contentEmpty.classList.toggle('is-hidden', mode !== 'empty');
    contentPaste.classList.toggle('is-hidden', mode !== 'paste-text');
    contentConvert.classList.toggle('is-hidden', mode !== 'convert-file');
    contentNotion.classList.toggle('is-hidden', mode !== 'notion');
    contentImport.classList.toggle('is-hidden', mode !== 'import-json');

    // Update action button text
    switch (mode) {
      case 'empty':
        btnAction.textContent = t('common.create', 'Create');
        break;
      case 'paste-text':
        btnAction.textContent = t('list.aiWizard.generate', 'Generate');
        break;
      case 'convert-file':
        btnAction.textContent = t('list.fileConverter.convert', 'Convert');
        break;
      case 'notion':
        btnAction.textContent = t('list.newPresentation.notion.import', 'Import');
        break;
      case 'import-json':
        btnAction.textContent = t('list.importJson', 'Import');
        break;
    }
  };

  btnModeEmpty.addEventListener('click', () => { mode = 'empty'; syncModeUi(); });
  btnModePaste.addEventListener('click', () => { mode = 'paste-text'; syncModeUi(); });
  btnModeConvert.addEventListener('click', () => { mode = 'convert-file'; syncModeUi(); });
  btnModeNotion.addEventListener('click', () => { mode = 'notion'; syncModeUi(); });
  btnModeImport.addEventListener('click', () => { mode = 'import-json'; syncModeUi(); });

  // ===== STATUS AND ACTIONS =====
  const status = h('div', { class: 'help modal-status', text: '' });
  const actions = h('div', { class: 'row is-end modal-actions' });

  let busy = false;
  let onKey = null;

  const close = () => {
    try {
      if (onKey) window.removeEventListener('keydown', onKey);
    } catch {}
    backdrop.remove();
  };

  const isDirty = () => {
    if (mode === 'paste-text') return !!String(pasteTextarea.value || '').trim();
    if (mode === 'empty') return !!String(emptyTitleInput.value || '').trim();
    if (mode === 'notion') return !!String(notionUrlInput.value || '').trim();
    return false;
  };

  const requestClose = () => {
    if (busy) return;
    if (
      isDirty() &&
      !confirm(t('list.newPresentation.confirmDiscard', 'Discard your input?'))
    ) {
      return;
    }
    close();
  };

  const setBusy = (v) => {
    busy = v;
    btnCancel.disabled = busy;
    btnAction.disabled = busy;
    emptyTitleInput.disabled = busy;
    pasteTextarea.disabled = busy;
    notionUrlInput.disabled = busy;
    convertFileInput.disabled = busy;
    importFileInput.disabled = busy;
    for (const sel of allThemeSelects) sel.disabled = busy;
    btnModeEmpty.disabled = busy;
    btnModePaste.disabled = busy;
    btnModeConvert.disabled = busy;
    btnModeNotion.disabled = busy;
    btnModeImport.disabled = busy;
  };

  // ===== ACTION HANDLERS =====
  const handleEmpty = async () => {
    const titleText = String(emptyTitleInput.value || '').trim();
    if (!titleText) {
      status.textContent = t('list.newPresentation.titleRequired', 'Please enter a title.');
      emptyTitleInput.focus();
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
            stepParagraphs: true,
            transitions: { preset: 'fade' },
          },
        }),
      });
      close();
      nav?.(`/app/${created.id}?lang=${encodeURIComponent(lang)}`);
    } catch (e) {
      status.textContent = String(e?.message || e);
      setBusy(false);
    }
  };

  const handlePasteText = async () => {
    const raw = String(pasteTextarea.value || '').trim();
    if (!raw) {
      status.textContent = t('list.aiWizard.pasteFirst', 'Paste content first.');
      pasteTextarea.focus();
      return;
    }
    setBusy(true);
    backdrop.style.display = 'none';

    const initialMessage = langMode === 'nl'
      ? 'Je presentatie wordt voorbereid...'
      : 'Preparing your presentation...';

    const loadingModal = showLoadingModal({
      h,
      root,
      initialMessage,
      title: langMode === 'nl' ? 'Presentatie genereren' : 'Generating presentation',
    });
    loadingModal.setProgress(5);

    let allStatusMessages = [];
    let currentMessageIndex = 0;
    let messageRotationTimer = null;
    const MESSAGE_INTERVAL = 6500;

    const rotateMessages = () => {
      if (currentMessageIndex < allStatusMessages.length) {
        loadingModal.update(allStatusMessages[currentMessageIndex]);
        const progress = Math.min(10 + Math.round((currentMessageIndex / allStatusMessages.length) * 75), 85);
        loadingModal.setProgress(progress);
        currentMessageIndex++;
        messageRotationTimer = setTimeout(rotateMessages, MESSAGE_INTERVAL);
      }
    };

    const stopRotation = () => {
      if (messageRotationTimer) {
        clearTimeout(messageRotationTimer);
        messageRotationTimer = null;
      }
    };

    try {
      const created = await generatePresentationStreaming({
        api,
        raw,
        lang: langMode,
        theme: themeId,
        vendor: null,
        settings: {
          stepParagraphs: true,
          transitions: { preset: 'fade' },
        },
        notionSourcePageId: null,
        onStatus: ({ message, progress }) => {
          if (!allStatusMessages.length) {
            loadingModal.update(message);
            if (progress) loadingModal.setProgress(progress);
          }
        },
        onMessages: ({ statusMessages }) => {
          allStatusMessages = statusMessages || [];
          if (allStatusMessages.length > 0) rotateMessages();
        },
        onError: ({ error }) => {
          stopRotation();
          loadingModal.update(error || t('editor.aiAppend.failed', 'Generation failed.'));
        },
      });

      stopRotation();
      loadingModal.update(langMode === 'nl' ? 'Klaar!' : 'Done!');
      loadingModal.setProgress(100);
      await new Promise((r) => setTimeout(r, 800));
      loadingModal.close();
      close();
      nav?.(`/app/${created.id}?lang=${encodeURIComponent(langMode)}`);
    } catch (e) {
      stopRotation();
      // Fallback to V1
      try {
        loadingModal.update(t('editor.aiAppend.generating', 'Generating...'));
        const created = await api('/api/ai/wizard', {
          method: 'POST',
          body: JSON.stringify({
            raw,
            lang: langMode,
            theme: themeId,
            settings: {
              stepParagraphs: true,
              transitions: { preset: 'fade' },
            },
          }),
        });
        loadingModal.update(langMode === 'nl' ? 'Klaar!' : 'Done!');
        loadingModal.setProgress(100);
        await new Promise((r) => setTimeout(r, 800));
        loadingModal.close();
        close();
        nav?.(`/app/${created.id}?lang=${encodeURIComponent(langMode)}`);
      } catch (fallbackError) {
        loadingModal.close();
        backdrop.style.display = '';
        status.textContent = String(fallbackError.message || fallbackError);
        setBusy(false);
      }
    }
  };

  const readFileAsDataUrl = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const handleConvertFile = async () => {
    if (!selectedConvertFile) {
      status.textContent = t('list.fileConverter.selectFirst', 'Select a file first.');
      return;
    }
    setBusy(true);
    status.textContent = t('list.fileConverter.reading', 'Reading file…');

    let dataUrl;
    try {
      dataUrl = await readFileAsDataUrl(selectedConvertFile);
    } catch (e) {
      status.textContent = String(e.message || e);
      setBusy(false);
      return;
    }

    backdrop.style.display = 'none';
    const initialMessage = uiLang === 'nl' ? 'Bestand wordt geconverteerd...' : 'Converting file...';
    const loadingModal = showLoadingModal({
      h,
      root,
      initialMessage,
      title: uiLang === 'nl' ? 'Bestand converteren' : 'Converting file',
    });
    loadingModal.setProgress(5);

    let allStatusMessages = [];
    let currentMessageIndex = 0;
    let messageRotationTimer = null;
    const MESSAGE_INTERVAL = 6500;

    const rotateMessages = () => {
      if (currentMessageIndex < allStatusMessages.length) {
        loadingModal.update(allStatusMessages[currentMessageIndex]);
        const progress = Math.min(10 + Math.round((currentMessageIndex / allStatusMessages.length) * 75), 85);
        loadingModal.setProgress(progress);
        currentMessageIndex++;
        messageRotationTimer = setTimeout(rotateMessages, MESSAGE_INTERVAL);
      }
    };

    const stopRotation = () => {
      if (messageRotationTimer) {
        clearTimeout(messageRotationTimer);
        messageRotationTimer = null;
      }
    };

    try {
      let useStreaming = true;
      let streamBuffer = '';

      try {
        const response = await fetch('/api/convert/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dataUrl,
            filename: selectedConvertFile.name,
            lang: 'auto',
            theme: themeId,
          }),
        });

        if (!response.ok || !response.body) {
          useStreaming = false;
        } else {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            streamBuffer += decoder.decode(value, { stream: true });
            const events = parseSSEChunk(streamBuffer);

            const lastNewline = streamBuffer.lastIndexOf('\n\n');
            if (lastNewline !== -1) streamBuffer = streamBuffer.slice(lastNewline + 2);

            for (const evt of events) {
              if (evt.event === 'status') {
                const phase = evt.data?.phase || '';
                if (phase === 'finalize' || phase === 'save' || !allStatusMessages.length) {
                  stopRotation();
                  loadingModal.update(evt.data?.message || '');
                  if (evt.data?.progress) loadingModal.setProgress(evt.data.progress);
                }
              } else if (evt.event === 'messages') {
                allStatusMessages = evt.data?.statusMessages || [];
                if (allStatusMessages.length > 0) rotateMessages();
              } else if (evt.event === 'complete') {
                stopRotation();
                const result = evt.data;
                const detectedLang = result.detectedLang || result.presentation?.lang || 'nl';
                loadingModal.update(uiLang === 'nl' ? 'Klaar!' : 'Done!');
                loadingModal.setProgress(100);
                await new Promise((r) => setTimeout(r, 800));
                loadingModal.close();
                close();
                nav?.(`/app/${result.presentation.id}?lang=${encodeURIComponent(detectedLang)}`);
                return;
              } else if (evt.event === 'error') {
                stopRotation();
                loadingModal.close();
                backdrop.style.display = '';
                status.textContent = evt.data?.error || t('list.fileConverter.failed', 'Conversion failed.');
                setBusy(false);
                return;
              }
            }
          }
        }
      } catch {
        useStreaming = false;
      }

      if (!useStreaming) {
        loadingModal.update(uiLang === 'nl' ? 'Bestand converteren...' : 'Converting file...');
        const result = await api('/api/convert', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl,
            filename: selectedConvertFile.name,
            lang: 'auto',
            theme: themeId,
          }),
        });

        if (result.success && result.presentation) {
          const detectedLang = result.detectedLang || result.presentation?.lang || 'nl';
          loadingModal.update(uiLang === 'nl' ? 'Klaar!' : 'Done!');
          loadingModal.setProgress(100);
          await new Promise((r) => setTimeout(r, 800));
          loadingModal.close();
          close();
          nav?.(`/app/${result.presentation.id}?lang=${encodeURIComponent(detectedLang)}`);
        } else {
          loadingModal.close();
          backdrop.style.display = '';
          status.textContent = result.error || t('list.fileConverter.failed', 'Conversion failed.');
          setBusy(false);
        }
      }
    } catch (e) {
      stopRotation();
      loadingModal.close();
      backdrop.style.display = '';
      status.textContent = String(e.message || e);
      setBusy(false);
    }
  };

  const handleImportJson = async () => {
    if (!selectedImportFile) {
      status.textContent = t('list.fileConverter.selectFirst', 'Select a file first.');
      return;
    }
    setBusy(true);
    status.textContent = t('list.newPresentation.importing', 'Importing…');

    try {
      const text = await selectedImportFile.text();
      const deck = JSON.parse(text);
      const created = await api('/api/presentations/import/json', {
        method: 'POST',
        body: JSON.stringify(deck),
      });
      close();
      nav?.(`/app/${created.id}`);
    } catch (e) {
      status.textContent = String(e?.message || e);
      setBusy(false);
    }
  };

  const handleNotion = async () => {
    const notionUrl = String(notionUrlInput.value || '').trim();
    if (!notionUrl) {
      status.textContent = t('list.newPresentation.notion.urlRequired', 'Please enter a Notion page URL.');
      notionUrlInput.focus();
      return;
    }
    setBusy(true);
    backdrop.style.display = 'none';

    const initialMessage = uiLang === 'nl' ? 'Notion-pagina wordt geïmporteerd...' : 'Importing Notion page...';
    const loadingModal = showLoadingModal({
      h,
      root,
      initialMessage,
      title: uiLang === 'nl' ? 'Notion importeren' : 'Importing from Notion',
    });
    loadingModal.setProgress(5);

    let allStatusMessages = [];
    let currentMessageIndex = 0;
    let messageRotationTimer = null;
    const MESSAGE_INTERVAL = 6500;

    const rotateMessages = () => {
      if (currentMessageIndex < allStatusMessages.length) {
        loadingModal.update(allStatusMessages[currentMessageIndex]);
        const progress = Math.min(10 + Math.round((currentMessageIndex / allStatusMessages.length) * 75), 85);
        loadingModal.setProgress(progress);
        currentMessageIndex++;
        messageRotationTimer = setTimeout(rotateMessages, MESSAGE_INTERVAL);
      }
    };

    const stopRotation = () => {
      if (messageRotationTimer) {
        clearTimeout(messageRotationTimer);
        messageRotationTimer = null;
      }
    };

    try {
      // Try streaming endpoint first
      let useStreaming = true;
      let streamBuffer = '';

      try {
        const response = await fetch('/api/notion/import/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: notionUrl,
            lang: 'auto',
            theme: themeId,
          }),
        });

        if (!response.ok || !response.body) {
          useStreaming = false;
        } else {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            streamBuffer += decoder.decode(value, { stream: true });
            const events = parseSSEChunk(streamBuffer);

            const lastNewline = streamBuffer.lastIndexOf('\n\n');
            if (lastNewline !== -1) streamBuffer = streamBuffer.slice(lastNewline + 2);

            for (const evt of events) {
              if (evt.event === 'status') {
                const phase = evt.data?.phase || '';
                if (phase === 'finalize' || phase === 'save' || !allStatusMessages.length) {
                  stopRotation();
                  loadingModal.update(evt.data?.message || '');
                  if (evt.data?.progress) loadingModal.setProgress(evt.data.progress);
                }
              } else if (evt.event === 'messages') {
                allStatusMessages = evt.data?.statusMessages || [];
                if (allStatusMessages.length > 0) rotateMessages();
              } else if (evt.event === 'complete') {
                stopRotation();
                const result = evt.data;
                const detectedLang = result.detectedLang || result.presentation?.lang || 'nl';
                loadingModal.update(uiLang === 'nl' ? 'Klaar!' : 'Done!');
                loadingModal.setProgress(100);
                await new Promise((r) => setTimeout(r, 800));
                loadingModal.close();
                close();
                nav?.(`/app/${result.presentation.id}?lang=${encodeURIComponent(detectedLang)}`);
                return;
              } else if (evt.event === 'error') {
                stopRotation();
                loadingModal.close();
                backdrop.style.display = '';
                status.textContent = evt.data?.error || t('list.newPresentation.notion.failed', 'Import failed.');
                setBusy(false);
                return;
              }
            }
          }
        }
      } catch {
        useStreaming = false;
      }

      // Fallback to non-streaming endpoint
      if (!useStreaming) {
        loadingModal.update(uiLang === 'nl' ? 'Notion-pagina importeren...' : 'Importing Notion page...');
        const result = await api('/api/notion/import', {
          method: 'POST',
          body: JSON.stringify({
            url: notionUrl,
            lang: 'auto',
            theme: themeId,
          }),
        });

        if (result.success && result.presentation) {
          const detectedLang = result.detectedLang || result.presentation?.lang || 'nl';
          loadingModal.update(uiLang === 'nl' ? 'Klaar!' : 'Done!');
          loadingModal.setProgress(100);
          await new Promise((r) => setTimeout(r, 800));
          loadingModal.close();
          close();
          nav?.(`/app/${result.presentation.id}?lang=${encodeURIComponent(detectedLang)}`);
        } else {
          loadingModal.close();
          backdrop.style.display = '';
          status.textContent = result.error || t('list.newPresentation.notion.failed', 'Import failed.');
          setBusy(false);
        }
      }
    } catch (e) {
      stopRotation();
      loadingModal.close();
      backdrop.style.display = '';
      status.textContent = String(e.message || e);
      setBusy(false);
    }
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: t('common.cancel', 'Cancel'),
    onclick: requestClose,
  });

  const btnAction = h('button', {
    class: 'btn btn-primary',
    text: t('common.create', 'Create'),
    onclick: async () => {
      switch (mode) {
        case 'empty':
          await handleEmpty();
          break;
        case 'paste-text':
          await handlePasteText();
          break;
        case 'convert-file':
          await handleConvertFile();
          break;
        case 'notion':
          await handleNotion();
          break;
        case 'import-json':
          await handleImportJson();
          break;
      }
    },
  });

  actions.append(btnCancel, btnAction);

  // ===== ASSEMBLE MODAL =====
  modal.append(
    title,
    modeWrap,
    contentEmpty,
    contentPaste,
    contentConvert,
    contentNotion,
    contentImport,
    status,
    actions
  );

  backdrop.append(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) requestClose();
  });

  onKey = (e) => {
    if (e.key === 'Escape' && !busy) requestClose();
    if (e.key === 'Enter' && !busy && mode === 'empty') btnAction.click();
  };
  window.addEventListener('keydown', onKey);

  root.append(backdrop);
  syncModeUi();
  emptyTitleInput.focus();
}
