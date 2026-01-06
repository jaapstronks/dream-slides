import { t } from '../../../lib/ui-i18n.js';
import { showLoadingModal } from '../../../lib/loading-modal.js';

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

export function openFileConverter({
  h,
  api,
  root,
  nav,
  readLangMode,
  writeLangMode,
  getSupportedLangs,
} = {}) {
  let llmVendor = null;
  let llmStatus = null;
  let selectedFile = null;

  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal modal-lg' });
  const title = h('h2', { text: t('list.fileConverter.title', 'Convert PowerPoint / PDF') });
  const help = h('div', {
    class: 'help modal-hint',
    text: t(
      'list.fileConverter.help',
      'Upload a .pptx or .pdf file to convert it into a presentation. The converter will extract content and use AI to create appropriate slides. Review the result afterwards.'
    ),
  });

  // File input
  const fileInputWrap = h('div', { class: 'stack modal-field' });
  const fileLabel = h('div', { class: 'field-label', text: t('list.fileConverter.file', 'File') });
  const fileRow = h('div', { class: 'row' });
  const fileInput = h('input', {
    type: 'file',
    accept: '.pptx,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf',
    class: 'form-input',
  });
  const fileInfo = h('div', { class: 'help', text: t('list.fileConverter.noFile', 'No file selected') });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) {
      selectedFile = file;
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      fileInfo.textContent = `${file.name} (${sizeMB} MB)`;
      btnConvert.disabled = false;
    } else {
      selectedFile = null;
      fileInfo.textContent = t('list.fileConverter.noFile', 'No file selected');
      btnConvert.disabled = true;
    }
  });

  fileRow.append(fileInput);
  fileInputWrap.append(fileLabel, fileRow, fileInfo);

  // LLM vendor selection
  const llmWrap = h('div', { class: 'stack modal-field-narrow' });
  const llmLabel = h('div', { class: 'field-label', text: 'LLM' });
  const llmSelect = h('select', { class: 'form-input is-compact' });
  llmSelect.append(h('option', { value: '', text: '—' }));
  llmSelect.value = '';
  llmSelect.addEventListener('change', () => {
    llmVendor = String(llmSelect.value || '').trim() || null;
    try {
      import('../../../lib/llm-vendor.js').then((m) =>
        m.writePreferredLlmVendor(llmVendor)
      );
    } catch {}
  });
  llmWrap.append(llmLabel, llmSelect);

  // Theme selection
  let themeId = 'ciiic';
  const themeWrap = h('div', { class: 'stack modal-field-narrow' });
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

  // Populate themes from server
  api('/api/themes')
    .then((resp) => {
      const themes = Array.isArray(resp?.themes) ? resp.themes : [];
      if (!themes.length) return;
      themeSelect.innerHTML = '';
      for (const theme of themes) {
        const id = String(theme?.id || '').trim();
        if (!id) continue;
        const label = String(theme?.label || id).trim() || id;
        themeSelect.append(h('option', { value: id, text: label }));
      }
      const wanted = String(themeId || '').trim();
      const hasWanted = Array.from(themeSelect.options).some((o) => o.value === wanted);
      themeId = hasWanted
        ? wanted
        : String(themeSelect.options?.[0]?.value || 'ciiic') || 'ciiic';
      themeSelect.value = themeId;
    })
    .catch(() => {});

  // Language selection
  const supportedList = Array.isArray(getSupportedLangs?.())
    ? getSupportedLangs()
    : ['nl', 'en-GB'];
  const supported = new Set(supportedList);
  let langMode = readLangMode();
  if (!supported.has(langMode)) {
    langMode = supported.has('nl') ? 'nl' : supported.has('en-GB') ? 'en-GB' : 'nl';
    writeLangMode(langMode);
  }

  const langHelp = h('div', {
    class: 'help',
    text:
      langMode === 'nl'
        ? t('editor.aiAppend.langHint.nl', 'Language mode: Dutch (AI output will be Dutch).')
        : t('editor.aiAppend.langHint.en', 'Language mode: English (UK) (AI output will be English).'),
  });

  const langSeg = h('div', {
    class: 'sb-segmented modal-lang-fixed',
    title: t('editor.langMode.title', 'Language mode (edit + present)'),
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
  btnNl.hidden = !supported.has('nl');
  btnEn.hidden = !supported.has('en-GB');
  btnNl.disabled = !supported.has('nl');
  btnEn.disabled = !supported.has('en-GB');
  langSeg.style.display = supported.has('nl') && supported.has('en-GB') ? '' : 'none';

  const syncLangUi = () => {
    btnNl.classList.toggle('is-active', langMode === 'nl');
    btnEn.classList.toggle('is-active', langMode === 'en-GB');
    langHelp.textContent =
      langMode === 'nl'
        ? t('editor.aiAppend.langHint.nl', 'Language mode: Dutch (AI output will be Dutch).')
        : t('editor.aiAppend.langHint.en', 'Language mode: English (UK) (AI output will be English).');
  };
  syncLangUi();

  // Status and report
  const status = h('div', { class: 'help modal-status' });
  const reportWrap = h('div', { class: 'stack modal-report is-hidden' });

  // Actions
  const actions = h('div', { class: 'row is-end modal-actions' });

  let busy = false;
  let onKey = null;

  const close = () => {
    try {
      if (onKey) window.removeEventListener('keydown', onKey);
    } catch {}
    backdrop.remove();
  };

  const requestClose = () => {
    if (busy) return;
    close();
  };

  const setBusy = (v) => {
    busy = v;
    btnConvert.disabled = busy || !selectedFile;
    btnCancel.disabled = busy;
    fileInput.disabled = busy;
    themeSelect.disabled = busy;
    llmSelect.disabled = busy;
    btnNl.disabled = busy;
    btnEn.disabled = busy;
  };

  const readFileAsDataUrl = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const renderReport = (report) => {
    reportWrap.innerHTML = '';
    reportWrap.classList.remove('is-hidden');

    if (report.slidesExtracted) {
      reportWrap.append(
        h('div', {
          class: 'help',
          text: t(
            'list.fileConverter.report.extracted',
            'Extracted {count} slides from the source file.',
            { count: report.slidesExtracted }
          ),
        })
      );
    }

    if (report.slidesConverted) {
      reportWrap.append(
        h('div', {
          class: 'help',
          text: t(
            'list.fileConverter.report.converted',
            'Created {count} slides in the new presentation.',
            { count: report.slidesConverted }
          ),
        })
      );
    }

    if (report.warnings?.length > 0) {
      const warningsEl = h('div', { class: 'modal-warnings' });
      warningsEl.append(
        h('div', {
          class: 'field-label',
          text: t('list.fileConverter.report.warnings', 'Warnings'),
        })
      );
      for (const w of report.warnings) {
        warningsEl.append(h('div', { class: 'help is-warning', text: `⚠️ ${w}` }));
      }
      reportWrap.append(warningsEl);
    }

    if (report.slidesWithIssues?.length > 0) {
      const issuesEl = h('div', { class: 'modal-issues' });
      issuesEl.append(
        h('div', {
          class: 'field-label',
          text: t('list.fileConverter.report.needsReview', 'Slides that may need review'),
        })
      );
      for (const issue of report.slidesWithIssues) {
        issuesEl.append(
          h('div', {
            class: 'help',
            text: `Slide ${issue.slideNumber} (${issue.type}): ${issue.reason}`,
          })
        );
      }
      reportWrap.append(issuesEl);
    }
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: t('common.cancel', 'Cancel'),
    onclick: requestClose,
  });

  const btnConvert = h('button', {
    class: 'btn btn-primary',
    text: t('list.fileConverter.convert', 'Convert'),
    disabled: true,
    onclick: async () => {
      if (!selectedFile) {
        status.textContent = t('list.fileConverter.selectFirst', 'Select a file first.');
        return;
      }

      status.textContent = t('list.fileConverter.reading', 'Reading file…');
      reportWrap.classList.add('is-hidden');
      setBusy(true);

      let dataUrl;
      try {
        dataUrl = await readFileAsDataUrl(selectedFile);
      } catch (e) {
        status.textContent = String(e.message || e);
        setBusy(false);
        return;
      }

      // Hide the converter modal and show loading modal
      backdrop.style.display = 'none';

      const initialMessage =
        langMode === 'nl'
          ? 'Bestand wordt geconverteerd...'
          : 'Converting file...';

      const loadingModal = showLoadingModal({
        h,
        root,
        initialMessage,
        title:
          langMode === 'nl'
            ? 'Bestand converteren'
            : 'Converting file',
      });

      loadingModal.setProgress(5);

      // Track status messages for rotation
      let allStatusMessages = [];
      let currentMessageIndex = 0;
      let messageRotationTimer = null;
      const MESSAGE_INTERVAL = 6500; // Show each message for ~6.5 seconds

      const rotateMessages = () => {
        if (currentMessageIndex < allStatusMessages.length) {
          loadingModal.update(allStatusMessages[currentMessageIndex]);
          const progress = Math.min(
            10 + Math.round((currentMessageIndex / allStatusMessages.length) * 75),
            85
          );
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
        // Try streaming endpoint first for better UX
        let useStreaming = true;
        let streamBuffer = '';
        let result = null;

        try {
          const response = await fetch('/api/convert/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dataUrl,
              filename: selectedFile.name,
              lang: langMode,
              theme: themeId,
              ...(llmVendor ? { vendor: llmVendor } : {}),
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
              if (lastNewline !== -1) {
                streamBuffer = streamBuffer.slice(lastNewline + 2);
              }

              for (const evt of events) {
                if (evt.event === 'status') {
                  const phase = evt.data?.phase || '';
                  // Always show finalize/save phase messages, they indicate real progress
                  if (phase === 'finalize' || phase === 'save' || !allStatusMessages.length) {
                    stopRotation(); // Stop content rotation for finalize messages
                    loadingModal.update(evt.data?.message || '');
                    if (evt.data?.progress) loadingModal.setProgress(evt.data.progress);
                  }
                } else if (evt.event === 'messages') {
                  allStatusMessages = evt.data?.statusMessages || [];
                  if (allStatusMessages.length > 0) {
                    rotateMessages();
                  }
                } else if (evt.event === 'complete') {
                  stopRotation();
                  result = evt.data;
                  loadingModal.update(
                    langMode === 'nl' ? 'Klaar!' : 'Done!'
                  );
                  loadingModal.setProgress(100);

                  await new Promise((r) => setTimeout(r, 800));
                  loadingModal.close();
                  close();
                  nav?.(`/app/${result.presentation.id}?lang=${encodeURIComponent(langMode)}`);
                  return;
                } else if (evt.event === 'error') {
                  stopRotation();
                  loadingModal.close();
                  backdrop.style.display = '';
                  status.textContent =
                    evt.data?.error || t('list.fileConverter.failed', 'Conversion failed.');
                  if (evt.data?.report) renderReport(evt.data.report);
                  setBusy(false);
                  return;
                }
              }
            }
          }
        } catch {
          useStreaming = false;
        }

        // Fallback to regular endpoint
        if (!useStreaming) {
          loadingModal.update(
            langMode === 'nl'
              ? 'Bestand converteren...'
              : 'Converting file...'
          );

          const result = await api('/api/convert', {
            method: 'POST',
            body: JSON.stringify({
              dataUrl,
              filename: selectedFile.name,
              lang: langMode,
              theme: themeId,
              ...(llmVendor ? { vendor: llmVendor } : {}),
            }),
          });

          if (result.success && result.presentation) {
            loadingModal.update(langMode === 'nl' ? 'Klaar!' : 'Done!');
            loadingModal.setProgress(100);

            await new Promise((r) => setTimeout(r, 800));
            loadingModal.close();
            close();
            nav?.(`/app/${result.presentation.id}?lang=${encodeURIComponent(langMode)}`);
          } else {
            loadingModal.close();
            backdrop.style.display = '';
            status.textContent =
              result.error || t('list.fileConverter.failed', 'Conversion failed.');
            if (result.report) {
              renderReport(result.report);
            }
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
    },
  });

  actions.append(btnCancel, btnConvert);

  modal.append(
    title,
    help,
    fileInputWrap,
    llmWrap,
    themeWrap,
    langSeg,
    langHelp,
    reportWrap,
    status,
    actions
  );

  backdrop.append(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) requestClose();
  });

  onKey = (e) => {
    if (e.key === 'Escape') requestClose();
  };
  window.addEventListener('keydown', onKey);

  root.append(backdrop);
  fileInput.focus();

  // Populate LLM dropdown from server
  try {
    import('../../../lib/llm-vendor.js')
      .then(async (m) => {
        llmStatus = await m.fetchLlmStatus(api);
        const configured = Array.isArray(llmStatus?.configuredVendors)
          ? llmStatus.configuredVendors
          : [];
        const initial = m.pickInitialVendor(llmStatus);
        llmSelect.innerHTML = '';
        for (const v of configured) {
          const norm = m.normalizeLlmVendor(v);
          if (!norm) continue;
          llmSelect.append(h('option', { value: norm, text: m.labelForVendor(norm) }));
        }
        llmVendor = initial;
        if (llmVendor) {
          llmSelect.value = llmVendor;
          m.writePreferredLlmVendor(llmVendor);
        } else {
          llmSelect.append(h('option', { value: '', text: '—' }));
          llmSelect.value = '';
        }
        llmSelect.disabled = busy || configured.length <= 1;
      })
      .catch(() => {});
  } catch {}
}
