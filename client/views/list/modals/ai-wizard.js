export function openAiWizard({
  h,
  api,
  root,
  nav,
  readLangMode,
  writeLangMode,
} = {}) {
  const readTransitionsPreset = (v) => {
    // Default conservative; we normalize later via the shared helper module.
    const s = String(v || '').trim();
    return s || 'none';
  };
  let llmVendor = null;
  let llmStatus = null;
  let notionEnabled = false;
  let notionKeyword = '';
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal' });
  const title = h('h2', { text: 'AI-presentatiewizard' });
  const help = h('div', {
    class: 'help modal-hint',
    text: 'Plak ruwe notities of een document. De wizard maakt een nieuwe presentatie op basis van onze diatypen (start met een titeldia, daarna secties + detaildia’s). Richtlijnen: een echte tijdlijn/roadmap met fases (verleden→heden→toekomst, Q1/Q2/Q3) wordt bij voorkeur “Roadmap”. Een meeting-agenda is meestal beter als “Lijstje” of bullets. Sets van 4–6 parallelle items (pijlers, doelen, principes) worden vaak “Iconen kaarten”. Publieksvragen horen als interactiedia (Poll / Likert / Slider / Feedback) — niet als gewone inhouddia. Een lijst met mensen (naam + rol) wordt meestal “Team cards”; een lijst met organisaties vaak “Logo wall”.',
  });
  const ta = h('textarea', {
    class: 'form-input form-textarea-lg',
  });
  const suggestWrap = h('div', {
    class: 'stack is-hidden',
  });
  const suggestTitle = h('div', {
    class: 'field-label',
    text: 'Notion',
  });
  const suggestSubjectsLabel = h('div', {
    class: 'help',
    text: 'Recente onderwerpen (of zoek hieronder op trefwoord).',
  });
  const suggestSearchRow = h('div', { class: 'row is-wrap' });
  const suggestKeywordInput = h('input', {
    class: 'form-input is-compact',
    type: 'text',
    placeholder: 'Zoekterm (optioneel)',
  });
  const btnKeywordSearch = h('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Zoek',
  });
  const btnKeywordGenerate = h('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: 'Zoek & genereer',
    title:
      'Zoek meerdere Notion-pagina’s over deze term en maak direct een presentatie.',
  });
  suggestSearchRow.append(
    suggestKeywordInput,
    btnKeywordSearch,
    btnKeywordGenerate
  );
  const suggestBtns = h('div', {
    class: 'row is-wrap',
  });
  suggestWrap.append(
    suggestTitle,
    suggestSearchRow,
    suggestSubjectsLabel,
    suggestBtns
  );
  const status = h('div', {
    class: 'help modal-status',
  });
  const actions = h('div', {
    class: 'row is-end modal-actions',
  });

  // LLM vendor selection (persisted in localStorage).
  const llmWrap = h('div', { class: 'stack modal-field-narrow' });
  const llmLabel = h('div', { class: 'field-label', text: 'LLM' });
  const llmSelect = h('select', { class: 'form-input is-compact' });
  llmSelect.append(h('option', { value: '', text: '—' }));
  llmSelect.value = '';
  llmSelect.addEventListener('change', () => {
    llmVendor = String(llmSelect.value || '').trim() || null;
    try {
      // Dynamically imported to keep this file dependency-light.
      import('../../../lib/llm-vendor.js').then((m) =>
        m.writePreferredLlmVendor(llmVendor)
      );
    } catch {}
  });
  llmWrap.append(llmLabel, llmSelect);

  // Theme is chosen at creation time (no theme switching later).
  let themeId = 'ciiic';
  const themeWrap = h('div', {
    class: 'stack modal-field-narrow',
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
  const langHelp = h('div', {
    class: 'help',
    text:
      langMode === 'nl'
        ? 'Taalmodus: Nederlands (AI output wordt Nederlands).'
        : 'Language mode: English (UK) (AI output will be English).',
  });
  const langSeg = h('div', {
    class: 'sb-segmented modal-lang-fixed',
    title: 'Taalmodus (bewerken + presenteren)',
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
  const syncLangUi = () => {
    btnNl.classList.toggle('is-active', langMode === 'nl');
    btnEn.classList.toggle('is-active', langMode === 'en-GB');
    langHelp.textContent =
      langMode === 'nl'
        ? 'Taalmodus: Nederlands (AI output wordt Nederlands).'
        : 'Language mode: English (UK) (AI output will be English).';
  };
  syncLangUi();

  // Presenter transition preset (deck-level; presenter-only).
  let transitionsPreset = readTransitionsPreset('none');
  const transitionsWrap = h('div', { class: 'stack modal-field-narrow' });
  const transitionsLabel = h('div', {
    class: 'field-label',
    text: 'Presenter overgang',
  });
  const transitionsSelect = h('select', { class: 'form-input is-compact' });
  const initTransitions = async () => {
    try {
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
        h('option', { value: 'none', text: 'Geen' }),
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
  const stepsWrap = h('div', { class: 'stack modal-field-narrow' });
  const stepsLabel = h('div', { class: 'field-label', text: 'Stappen' });
  const stepsSeg = h('div', { class: 'sb-segmented is-toggle' });
  const btnStepsOff = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'Uit',
    onclick: () => {
      stepParagraphs = false;
      syncStepsUi();
    },
  });
  const btnStepsOn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'Aan',
    onclick: () => {
      stepParagraphs = true;
      syncStepsUi();
    },
  });
  stepsSeg.append(btnStepsOff, btnStepsOn);
  const stepsHelp = h('div', {
    class: 'help',
    text: 'Tekst/elementen stap voor stap tijdens presenteren (←/→ of spatie).',
  });
  const syncStepsUi = () => {
    btnStepsOff.classList.toggle('is-active', !stepParagraphs);
    btnStepsOn.classList.toggle('is-active', !!stepParagraphs);
    btnStepsOff.setAttribute('aria-pressed', stepParagraphs ? 'false' : 'true');
    btnStepsOn.setAttribute('aria-pressed', stepParagraphs ? 'true' : 'false');
  };
  syncStepsUi();
  stepsWrap.append(stepsLabel, stepsSeg, stepsHelp);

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
        'Je hebt tekst ingevuld. Wil je de wizard sluiten en je invoer weggooien?'
      )
    ) {
      ta.focus();
      return;
    }
    close();
  };
  const setBusy = (v) => {
    busy = v;
    btnCreate.disabled = busy;
    btnSuggest.disabled = busy || !notionEnabled;
    btnCancel.disabled = busy;
    ta.disabled = busy;
    themeSelect.disabled = busy;
    transitionsSelect.disabled = busy;
    btnStepsOff.disabled = busy;
    btnStepsOn.disabled = busy;
    llmSelect.disabled = busy;
    btnNl.disabled = busy;
    btnEn.disabled = busy;
    suggestKeywordInput.disabled = busy;
    btnKeywordSearch.disabled = busy || !notionEnabled;
    btnKeywordGenerate.disabled = busy || !notionEnabled;
    for (const el of Array.from(suggestBtns.querySelectorAll('button'))) {
      el.disabled = busy;
    }
  };

  const runWizardFromRaw = async (raw) => {
    const created = await api('/api/ai/wizard', {
      method: 'POST',
      body: JSON.stringify({
        raw,
        lang: langMode,
        theme: themeId,
        settings: {
          stepParagraphs: !!stepParagraphs,
          transitions: { preset: transitionsPreset },
        },
        ...(llmVendor ? { vendor: llmVendor } : {}),
      }),
    });
    close();
    nav?.(`/app/${created.id}?lang=${encodeURIComponent(langMode)}`);
  };

  const loadSubjects = async ({ keyword = '' } = {}) => {
    const kw = String(keyword || '').trim();
    notionKeyword = kw;
    const resp = await api('/api/notion/subjects', {
      method: 'POST',
      body: JSON.stringify(kw ? { keyword: kw } : {}),
    });
    const subjects = Array.isArray(resp?.subjects) ? resp.subjects : [];
    suggestBtns.innerHTML = '';
    if (!subjects.length) return [];
    for (const s of subjects) {
      const pageId = String(s?.pageId || '').trim();
      const subjTitle = String(s?.title || '').trim();
      const subjKeyword = String(s?.keyword || '').trim();
      if (!pageId) continue;
      const b = h('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: subjTitle || 'Onderwerp',
        onclick: async () => {
          if (busy) return;
          status.textContent = 'Bezig met genereren…';
          setBusy(true);
          try {
            const chosenKeyword =
              String(suggestKeywordInput.value || '').trim() || subjKeyword;
            const composed = await api('/api/notion/compose', {
              method: 'POST',
              body: JSON.stringify({
                pageId,
                ...(chosenKeyword ? { keyword: chosenKeyword } : {}),
              }),
            });
            const raw = String(composed?.raw || '').trim();
            if (!raw) throw new Error('Geen Notion-inhoud gevonden.');
            await runWizardFromRaw(raw);
          } catch (e) {
            status.textContent = String(e.message || e);
          } finally {
            setBusy(false);
          }
        },
      });
      suggestBtns.append(b);
    }
    return subjects;
  };

  const btnCancel = h('button', {
    class: 'btn btn-secondary',
    text: 'Annuleren',
    onclick: requestClose,
  });
  const btnSuggest = h('button', {
    class: 'btn btn-secondary',
    text: 'Doe een suggestie',
    title:
      'Haal een recente Notion-pagina op (optioneel; vereist NOTION_SECRET op de server).',
    onclick: async () => {
      if (busy) return;
      status.textContent = 'Onderwerpen ophalen…';
      setBusy(true);
      try {
        suggestKeywordInput.value = '';
        notionKeyword = '';
        const subjects = await loadSubjects({ keyword: '' });
        if (!subjects.length) {
          status.textContent = 'Geen onderwerpen gevonden.';
          return;
        }
        status.textContent = 'Kies een onderwerp…';
      } catch (e) {
        status.textContent = String(e.message || e);
      } finally {
        setBusy(false);
      }
    },
  });
  const btnCreate = h('button', {
    class: 'btn btn-primary',
    text: 'Genereren',
    onclick: async () => {
      const raw = ta.value || '';
      if (!raw.trim()) {
        status.textContent = 'Plak eerst inhoud.';
        return;
      }
      status.textContent = 'Bezig met genereren…';
      setBusy(true);
      try {
        await runWizardFromRaw(raw);
      } catch (e) {
        status.textContent = String(e.message || e);
      } finally {
        setBusy(false);
      }
    },
  });

  actions.append(btnSuggest, btnCancel, btnCreate);
  modal.append(
    title,
    help,
    llmWrap,
    themeWrap,
    transitionsWrap,
    stepsWrap,
    langSeg,
    langHelp,
    suggestWrap,
    ta,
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
  ta.focus();

  suggestKeywordInput.addEventListener('input', () => {
    notionKeyword = String(suggestKeywordInput.value || '').trim();
  });
  btnKeywordSearch.addEventListener('click', async () => {
    if (busy || !notionEnabled) return;
    const kw = String(suggestKeywordInput.value || '').trim();
    if (!kw) {
      status.textContent = 'Vul een zoekterm in.';
      suggestKeywordInput.focus();
      return;
    }
    status.textContent = 'Zoeken…';
    setBusy(true);
    try {
      const subjects = await loadSubjects({ keyword: kw });
      if (!subjects.length) {
        status.textContent = 'Geen onderwerpen gevonden voor deze zoekterm.';
        return;
      }
      suggestWrap.classList.remove('is-hidden');
      status.textContent = 'Kies een onderwerp…';
    } catch (e) {
      status.textContent = String(e.message || e);
    } finally {
      setBusy(false);
    }
  });
  btnKeywordGenerate.addEventListener('click', async () => {
    if (busy || !notionEnabled) return;
    const kw = String(suggestKeywordInput.value || '').trim();
    if (kw.length < 3) {
      status.textContent = 'Zoekterm is te kort.';
      suggestKeywordInput.focus();
      return;
    }
    status.textContent = 'Bezig met genereren…';
    setBusy(true);
    try {
      const composed = await api('/api/notion/compose', {
        method: 'POST',
        body: JSON.stringify({ keyword: kw }),
      });
      const raw = String(composed?.raw || '').trim();
      if (!raw) throw new Error('Geen Notion-inhoud gevonden.');
      await runWizardFromRaw(raw);
    } catch (e) {
      status.textContent = String(e.message || e);
    } finally {
      setBusy(false);
    }
  });

  // Enable Notion suggestions when the server is configured.
  api('/api/notion/status')
    .then((resp) => {
      notionEnabled = !!resp?.enabled;
      btnSuggest.disabled = busy || !notionEnabled;
      btnSuggest.classList.toggle('is-hidden', !notionEnabled);
      // Show the Notion search UI immediately when enabled.
      suggestWrap.classList.toggle('is-hidden', !notionEnabled);
      btnKeywordSearch.disabled = busy || !notionEnabled;
      btnKeywordGenerate.disabled = busy || !notionEnabled;
    })
    .catch(() => {
      notionEnabled = false;
      btnSuggest.disabled = true;
      btnSuggest.classList.add('is-hidden');
      suggestWrap.classList.add('is-hidden');
      btnKeywordSearch.disabled = true;
      btnKeywordGenerate.disabled = true;
    });

  // Populate LLM dropdown from server, with localStorage default.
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
          llmSelect.append(
            h('option', { value: norm, text: m.labelForVendor(norm) })
          );
        }
        llmVendor = initial;
        if (llmVendor) {
          llmSelect.value = llmVendor;
          m.writePreferredLlmVendor(llmVendor);
        } else {
          llmSelect.append(h('option', { value: '', text: '—' }));
          llmSelect.value = '';
        }
        // If only one vendor is configured, keep it visible but non-distracting.
        llmSelect.disabled = busy || configured.length <= 1;
      })
      .catch(() => {});
  } catch {
    // ignore
  }
}


