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
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });
  const title = h('h2', { text: 'AI: slides toevoegen' });
  const help = h('div', {
    class: 'help',
    text: 'Beschrijf wat je wilt toevoegen. Je mag één of meerdere slides in één keer vragen. De AI ziet ook de bestaande presentatie en probeert logisch aan te sluiten. Als je om een foto/afbeelding vraagt, wordt een bestaande achtergrondafbeelding gebruikt als placeholder (die je daarna kunt vervangen).',
  });
  const ta = h('textarea', {
    class: 'form-input',
    style: 'min-height:220px; resize:vertical',
    placeholder:
      'Bijv.\n- Voeg 2 slides toe over de aanpak en planning\n- Voeg een slide toe met een foto (placeholder) en 4 bullets met de kernpunten\n',
  });
  const status = h('div', {
    class: 'help',
    style: 'min-height:18px',
  });
  const actions = h('div', {
    class: 'row',
    style: 'justify-content:flex-end; margin-top:10px',
  });

  let busy = false;
  const close = () => backdrop.remove();
  const setBusy = (v) => {
    busy = v;
    btnAdd.disabled = busy;
    btnCancel.disabled = busy;
    ta.disabled = busy;
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: 'Annuleren',
    onclick: close,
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
          body: JSON.stringify({ raw, deck }),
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
  modal.append(title, help, ta, status, actions);
  backdrop.append(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && !busy) close();
  });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !busy) close();
    },
    { once: true }
  );
  root.append(backdrop);
  ta.focus();
}


