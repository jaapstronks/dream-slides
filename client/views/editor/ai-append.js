import { normalizeLang } from '../../lib/i18n.js';
import {
  fetchLlmStatus,
  labelForVendor,
  normalizeLlmVendor,
  pickInitialVendor,
  readPreferredLlmVendor,
  writePreferredLlmVendor,
} from '../../lib/llm-vendor.js';
import { t } from '../../lib/ui-i18n.js';
import { createBusyManager } from '../../lib/busy.js';

export function openAiAppendWizard({
  root,
  pres,
  getSelectedSlideId,
  setSelectedSlideId,
  markDirty,
  rerenderSlideList,
  rerenderEditor,
  rerenderPreview,
  api,
  h,
} = {}) {
  const langMode = normalizeLang(pres?.i18n?.active) || 'nl';
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });
  const title = h('h2', {
    text: t('editor.aiAppend.title', 'AI: add slides'),
  });
  const langHint = h('div', {
    class: 'help',
    text:
      langMode === 'nl'
        ? t(
            'editor.aiAppend.langHint.nl',
            'Language mode: Dutch (AI output will be Dutch).'
          )
        : t(
            'editor.aiAppend.langHint.en',
            'Language mode: English (UK) (AI output will be English).'
          ),
  });
  const help = h('div', {
    class: 'help modal-hint-lg',
    text: t(
      'editor.aiAppend.help',
      'Describe what you want to add. You can request one or multiple slides at once. The AI also sees the existing presentation and tries to fit in logically. If you ask for a photo/image, an existing background image will be used as a placeholder (which you can replace afterwards).'
    ),
  });
  const ta = h('textarea', {
    class: 'form-input form-textarea-lg',
    placeholder:
      t(
        'editor.aiAppend.placeholder',
        'E.g.\n- Add 2 slides about approach and planning\n- Add a slide with a photo (placeholder) and 4 bullet points with key messages\n- Add a “list” slide with 6 tips (bullets)\n- Add a chart slide with a bar chart based on these numbers: ...\n'
      ),
  });
  const status = h('div', {
    class: 'help ui-status-line',
  });
  const actions = h('div', {
    class: 'row is-end modal-actions',
  });

  // LLM vendor selection (persisted, shared with AI wizard + translations).
  let llmVendor = readPreferredLlmVendor();
  const llmWrap = h('div', { class: 'stack modal-field-narrow' });
  const llmLabel = h('div', { class: 'field-label', text: 'LLM' });
  const llmSelect = h('select', { class: 'form-input is-compact' });
  llmSelect.append(h('option', { value: '', text: '—' }));
  llmSelect.value = llmVendor || '';
  llmSelect.addEventListener('change', () => {
    llmVendor = String(llmSelect.value || '').trim() || null;
    writePreferredLlmVendor(llmVendor);
  });
  llmWrap.append(llmLabel, llmSelect);

  let onKey = null;
  const close = () => {
    try {
      if (onKey) window.removeEventListener('keydown', onKey);
    } catch {
      // ignore
    }
    backdrop.remove();
  };
  const isDirty = () => !!String(ta.value || '').trim();

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: t('common.cancel', 'Cancel'),
  });
  const btnAdd = h('button', {
    class: 'btn btn-primary',
    text: t('editor.aiAppend.generateAdd', 'Generate & add'),
  });

  const busyManager = createBusyManager({
    elements: [btnAdd, btnCancel, ta],
    onBusyChange: (busy) => {
      // llmSelect has conditional disable logic
      llmSelect.disabled = busy || llmSelect.options.length <= 1;
    },
  });

  const requestClose = () => {
    if (busyManager.isBusy()) return;
    if (
      isDirty() &&
      !confirm(
        t(
          'editor.aiAppend.confirmDiscard',
          'You have entered text. Close this wizard and discard your input?'
        )
      )
    ) {
      ta.focus();
      return;
    }
    close();
  };

  btnCancel.onclick = requestClose;

  btnAdd.onclick = async () => {
    const raw = ta.value || '';
    if (!raw.trim()) {
      status.textContent = t(
        'editor.aiAppend.required',
        'First describe what you want to add.'
      );
      return;
    }

    status.textContent = t('editor.aiAppend.generating', 'Generating…');
    busyManager.setBusy(true);
    try {
      const deck = {
        title: pres.title,
        theme: pres.theme,
        slides: (pres.slides || []).map((s) => ({
          type: s?.type,
          content: s?.content || {},
        })),
      };
      const resp = await api('/api/ai/append-slides', {
        method: 'POST',
        body: JSON.stringify({
          raw,
          deck,
          lang: langMode,
          ...(llmVendor ? { vendor: llmVendor } : {}),
        }),
      });
      const newSlides = Array.isArray(resp?.slides) ? resp.slides : [];
      if (!newSlides.length) {
        status.textContent = t(
          'editor.aiAppend.noneReceived',
          'No slides received (please try again).'
        );
        return;
      }

      // Insert directly after the selected slide (or append at end).
      const selected = getSelectedSlideId?.();
      const idx = (pres.slides || []).findIndex((s) => s.id === selected);
      const insertAt = idx >= 0 ? idx + 1 : pres.slides.length;
      pres.slides.splice(insertAt, 0, ...newSlides);

      setSelectedSlideId?.(newSlides[0]?.id || selected);
      markDirty?.();
      rerenderSlideList?.();
      rerenderEditor?.();
      rerenderPreview?.();
      close();
    } catch (e) {
      status.textContent = String(e.message || e);
    } finally {
      busyManager.setBusy(false);
    }
  };

  actions.append(btnCancel, btnAdd);
  modal.append(title, llmWrap, langHint, help, ta, status, actions);
  backdrop.append(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) requestClose();
  });
  onKey = (e) => {
    if (e.key === 'Escape') requestClose();
  };
  window.addEventListener('keydown', onKey);
  root.append(backdrop);
  ta.focus();

  // Populate LLM dropdown from server; default to server defaultVendor or stored value.
  fetchLlmStatus(api)
    .then((st) => {
      const configured = Array.isArray(st?.configuredVendors)
        ? st.configuredVendors
        : [];
      const initial = pickInitialVendor(st);
      llmSelect.innerHTML = '';
      for (const v of configured) {
        const norm = normalizeLlmVendor(v);
        if (!norm) continue;
        llmSelect.append(
          h('option', { value: norm, text: labelForVendor(norm) })
        );
      }
      llmVendor = initial;
      if (llmVendor) {
        llmSelect.value = llmVendor;
        writePreferredLlmVendor(llmVendor);
      } else {
        llmSelect.append(h('option', { value: '', text: '—' }));
        llmSelect.value = '';
      }
      llmSelect.disabled = busy || configured.length <= 1;
    })
    .catch(() => {});
}


