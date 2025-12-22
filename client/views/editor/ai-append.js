import { normalizeLang } from '../../lib/i18n.js';
import {
  fetchLlmStatus,
  labelForVendor,
  normalizeLlmVendor,
  pickInitialVendor,
  readPreferredLlmVendor,
  writePreferredLlmVendor,
} from '../../lib/llm-vendor.js';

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
  const title = h('h2', { text: 'AI: slides toevoegen' });
  const langHint = h('div', {
    class: 'help',
    text:
      langMode === 'nl'
        ? 'Taalmodus: Nederlands (AI output wordt Nederlands).'
        : 'Language mode: English (UK) (AI output will be English).',
  });
  const help = h('div', {
    class: 'help modal-hint-lg',
    text: 'Beschrijf wat je wilt toevoegen. Je mag één of meerdere slides in één keer vragen. De AI ziet ook de bestaande presentatie en probeert logisch aan te sluiten. Als je om een foto/afbeelding vraagt, wordt een bestaande achtergrondafbeelding gebruikt als placeholder (die je daarna kunt vervangen).',
  });
  const ta = h('textarea', {
    class: 'form-input form-textarea-lg',
    placeholder:
      'Bijv.\n- Voeg 2 slides toe over de aanpak en planning\n- Voeg een slide toe met een foto (placeholder) en 4 bullets met de kernpunten\n- Voeg een "lijstje" slide toe met 6 tips (bullets)\n- Voeg een chart slide toe met een bar chart op basis van deze cijfers: ...\n',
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
  const isDirty = () => !!String(ta.value || '').trim();
  const requestClose = () => {
    if (busy) return;
    if (
      isDirty() &&
      !confirm(
        'Je hebt tekst ingevuld. Wil je deze wizard sluiten en je invoer weggooien?'
      )
    ) {
      ta.focus();
      return;
    }
    close();
  };
  const setBusy = (v) => {
    busy = v;
    btnAdd.disabled = busy;
    btnCancel.disabled = busy;
    ta.disabled = busy;
    llmSelect.disabled = busy || llmSelect.options.length <= 1;
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: 'Annuleren',
    onclick: requestClose,
  });
  const btnAdd = h('button', {
    class: 'btn btn-primary',
    text: 'Genereren & toevoegen',
    onclick: async () => {
      const raw = ta.value || '';
      if (!raw.trim()) {
        status.textContent = 'Beschrijf eerst wat je wilt toevoegen.';
        return;
      }

      status.textContent = 'Bezig met genereren…';
      setBusy(true);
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
          status.textContent = 'Geen slides ontvangen (probeer het opnieuw).';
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
        setBusy(false);
      }
    },
  });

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


