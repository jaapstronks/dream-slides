export function openNewPresentationModal({
  h,
  api,
  root,
  nav,
  readLangMode,
  writeLangMode,
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });
  const title = h('h2', { text: 'Nieuwe presentatie' });
  const help = h('div', {
    class: 'help',
    style: 'margin-bottom:10px;',
    text: 'Kies een titel en taal. Daarna ga je direct naar de editor in die taal.',
  });

  const input = h('input', {
    class: 'form-input',
    placeholder: 'Titel…',
    value: '',
    // Slightly narrower than full modal width for nicer rhythm.
    style: 'width:min(520px, 100%); box-sizing:border-box;',
  });

  // Theme is chosen at creation time (no theme switching later).
  let themeId = 'ciiic';
  const themeWrap = h('div', {
    class: 'stack',
    style: 'margin-top: 8px; max-width: 320px;',
  });
  const themeLabel = h('div', { class: 'field-label', text: 'Thema' });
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

  let langMode = readLangMode();
  const langWrap = h('div', {
    class: 'stack',
    style: 'margin-top: 10px; width: fit-content;',
  });
  const langLabel = h('div', { class: 'field-label', text: 'Taal' });
  const langSeg = h('div', {
    class: 'sb-segmented is-toggle',
    style: 'width: fit-content;',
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
  syncLangUi();

  const status = h('div', {
    class: 'help',
    style: 'min-height:18px; margin-top:8px;',
    text: '',
  });
  const actions = h('div', {
    class: 'row',
    style: 'justify-content:flex-end; margin-top:10px',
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
    input.disabled = busy;
    themeSelect.disabled = busy;
    btnNl.disabled = busy;
    btnEn.disabled = busy;
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: 'Annuleren',
    onclick: () => {
      if (busy) return;
      close();
    },
  });
  const btnCreate = h('button', {
    class: 'btn btn-primary',
    text: 'Maken',
    onclick: async () => {
      const t = String(input.value || '').trim();
      if (!t) {
        status.textContent = 'Vul een titel in.';
        input.focus();
        return;
      }
      const lang = langMode === 'en-GB' ? 'en-GB' : 'nl';
      setBusy(true);
      status.textContent = 'Aanmaken…';
      try {
        const created = await api('/api/presentations', {
          method: 'POST',
          body: JSON.stringify({ title: t, lang, theme: themeId }),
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

  modal.append(title, help, input, themeWrap, langWrap, status, actions);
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


