import { SLIDE_TYPES as LOCAL_SLIDE_TYPES } from '../../shared/slide-schemas.js';
import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { toast } from '../lib/toast.js';
import { $, $$, h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import {
  cleanupSlideRuntimes,
  mountSlideInto,
  renderSlideElement,
} from '../lib/slide-render.js';
import {
  TITLE_BG_PRESETS,
  lockDocumentScroll,
  makeNewSlide,
} from './editor/editor-utils.js';
import { setupPublishExportDropdown } from './editor/publish-export.js';
import { openAiAppendWizard as openAiAppendWizardModal } from './editor/ai-append.js';
import {
  openImageLibraryPicker,
  readFileAsDataUrl,
} from './editor/image-library-picker.js';
import { createFieldRenderers } from './editor/fields.js';
import { setupSlideList } from './editor/slide-list.js';
import { createRerenderEditor } from './editor/editor-form.js';
import { normalizeLang, otherLang } from '../lib/i18n.js';
import { phosphorIconUrl } from '../../shared/phosphor-icons.js';
import { loadThemeById } from '../lib/theme.js';

export async function renderEditor(
  root,
  id,
  { nav, user } = {}
) {
  const startUrl = new URL(location.href);
  const initialLang = startUrl.searchParams.get('lang');
  const newFlag = startUrl.searchParams.get('new') === '1';
  const langParam =
    initialLang === 'nl' || initialLang === 'en-GB'
      ? `?lang=${encodeURIComponent(initialLang)}`
      : '';
  const pres = await api(
    `/api/presentations/${id}${langParam}`
  );
  const theme = await loadThemeById(pres?.theme);

  // New blank deck UX: prompt once to name it (avoid users leaving "Untitled presentation").
  const newTitleKey = `ps:new-title:${id}`;
  if (newFlag) {
    try {
      sessionStorage.setItem(newTitleKey, '1');
      startUrl.searchParams.delete('new');
      history.replaceState(null, '', startUrl.toString());
    } catch {
      // ignore
    }
  }
  pres.i18n =
    pres.i18n && typeof pres.i18n === 'object'
      ? pres.i18n
      : {};
  pres.i18n.versions =
    pres.i18n.versions &&
    typeof pres.i18n.versions === 'object'
      ? pres.i18n.versions
      : {};
  if (
    pres.i18n.active !== 'nl' &&
    pres.i18n.active !== 'en-GB'
  ) {
    pres.i18n.active =
      initialLang === 'nl' || initialLang === 'en-GB'
        ? initialLang
        : pres.i18n.dominant === 'nl' ||
          pres.i18n.dominant === 'en-GB'
        ? pres.i18n.dominant
        : 'nl';
  }
  if (
    pres.i18n.dominant !== 'nl' &&
    pres.i18n.dominant !== 'en-GB'
  ) {
    pres.i18n.dominant = pres.i18n.active;
  }
  // Single source of truth: one "language mode" for both edit & present.
  pres.i18n.dominant = pres.i18n.active;
  // Ensure the active version exists and references the current editable buffers.
  if (!pres.i18n.versions[pres.i18n.active]) {
    pres.i18n.versions[pres.i18n.active] = {
      title: pres.title,
      slides: pres.slides,
    };
  } else {
    pres.i18n.versions[pres.i18n.active].title = pres.title;
    pres.i18n.versions[pres.i18n.active].slides =
      pres.slides;
  }
  if (!pres.i18n.versions[pres.i18n.dominant]) {
    pres.i18n.versions[pres.i18n.dominant] = {
      title: pres.title,
      slides: pres.slides,
    };
  }
  // Back-compat: notes are optional; normalize to empty string
  for (const s of pres?.slides || []) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }

  // Load slide type meta from server so the editor UI can't get out of sync with validation.
  let SLIDE_TYPES = null;
  try {
    SLIDE_TYPES = await api('/api/slide-types');
  } catch {
    // Back-compat fallback (older server).
    SLIDE_TYPES = Object.fromEntries(
      Object.entries(LOCAL_SLIDE_TYPES).map(([k, v]) => [
        k,
        {
          label: v.label,
          fields: v.fields,
          defaults: v.defaults,
        },
      ])
    );
  }

  let PARTNER_LOGOS = [];
  try {
    const resp = await api('/api/assets/partnerlogos');
    PARTNER_LOGOS = Array.isArray(resp?.logos)
      ? resp.logos
      : [];
  } catch {
    PARTNER_LOGOS = [];
  }

  let BACKGROUNDS = [];
  try {
    const resp = await api('/api/assets/backgrounds');
    BACKGROUNDS = Array.isArray(resp?.backgrounds)
      ? resp.backgrounds
      : [];
  } catch {
    BACKGROUNDS = [];
  }

  let selectedSlideId = pres.slides?.[0]?.id || null;
  let dirty = false;
  let saving = false;
  let lastError = '';
  let autosaveTimer = null;
  let uiRefreshTimer = null;
  let detachThumbScale = () => {};
  let detachTopbarDropdown = () => {};
  let translateBusy = false;

  // Open overlays register a close() here so cleanup can safely close them.
  const openOverlayClosers = new Set();

  // Placeholders filled in after view setup.
  let rerenderSlideList = () => {};
  let rerenderEditor = () => {};
  let rerenderPreview = () => {};
  let updateSelectedSlideListItem = () => {};
  let detachSlideListKeys = () => {};

  let editVersion = 0;
  let savedVersion = 0;
  let saveInFlight = null;
  let saveQueued = false;
  let slideDrawerOpen = false;
  let slideDrawerAfterId = null;
  let lastNotesSlideId = null;
  let notesSessionId = null;
  let notesSessionInFlight = null;

  const ensureNotesSession = async () => {
    if (notesSessionId) return notesSessionId;
    if (notesSessionInFlight) return notesSessionInFlight;
    notesSessionInFlight = (async () => {
      const created = await api('/api/present-sessions', {
        method: 'POST',
        body: JSON.stringify({ presentationId: id }),
      });
      const sid = created?.sessionId;
      if (!sid) throw new Error('No sessionId');
      notesSessionId = sid;
      return sid;
    })();
    try {
      return await notesSessionInFlight;
    } finally {
      notesSessionInFlight = null;
    }
  };

  const shell = h('div', {
    class: 'app-shell editor-shell',
  });
  let topbarTitle = null;

  const setTitle = (nextTitle) => {
    const next = String(nextTitle || '').trim();
    if (!next) return false;
    pres.title = next;
    if (
      pres?.i18n?.active &&
      pres?.i18n?.versions &&
      pres.i18n.versions[pres.i18n.active]
    ) {
      pres.i18n.versions[pres.i18n.active].title = next;
    }
    if (topbarTitle) {
      topbarTitle.textContent = next;
      topbarTitle.title = next;
    }
    markDirty();
    // Nudge an immediate save so the title is persisted quickly.
    requestSave();
    return true;
  };

  const openTitleModal = ({ mode = 'edit' } = {}) => {
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', { class: 'modal' });

    const header = h('div', {
      class: 'row spread',
      style: 'align-items:center',
    });
    const title = h('h2', {
      text:
        mode === 'new'
          ? 'Geef je presentatie een titel'
          : 'Titel wijzigen',
    });
    const closeBtn = h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => close({ clearNew: true }),
    });
    header.append(title, closeBtn);

    const hint = h('div', {
      class: 'help',
      style: 'margin-bottom: 8px;',
      text:
        mode === 'new'
          ? 'Dit helpt je om later presentaties terug te vinden.'
          : 'De titel wordt automatisch opgeslagen.',
    });

    const input = h('input', {
      class: 'form-input',
      value: pres.title,
      placeholder: 'Bijv. Jaarplan 2026',
      autocomplete: 'off',
      autofocus: true,
    });

    const status = h('div', {
      class: 'small',
      style:
        'min-height:18px; opacity:0.85; margin-top:8px;',
      text: '',
    });

    const sync = () => {
      const v = String(input.value || '').trim();
      if (!v) {
        status.textContent = 'Vul een titel in.';
        return;
      }
      status.textContent = '';
      setTitle(v);
    };
    input.addEventListener('input', sync);
    input.addEventListener('blur', () => {
      const v = String(input.value || '').trim();
      if (v) return;
      // Don't allow an empty title; restore the last saved title for clarity.
      input.value = pres.title || '';
      status.textContent = '';
    });

    const onKey = (e) => {
      if (e.key === 'Escape') close({ clearNew: true });
    };

    const close = ({ clearNew } = {}) => {
      try {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
      } finally {
        openOverlayClosers.delete(close);
        if (clearNew) {
          try {
            sessionStorage.removeItem(newTitleKey);
          } catch {
            // ignore
          }
        }
      }
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close({ clearNew: true });
    });

    modal.append(header, hint, input, status);
    backdrop.append(modal);
    root.append(backdrop);
    openOverlayClosers.add(close);
    document.addEventListener('keydown', onKey);
    // Ensure status reflects current content, but don't force-save immediately.
    status.textContent = String(input.value || '').trim()
      ? ''
      : 'Vul een titel in.';
    try {
      input.focus();
      input.select();
    } catch {
      // ignore
    }
  };

  let lastErrorToast = '';
  let dirtyToastShown = false;
  const updatePills = () => {
    if (lastError && lastError !== lastErrorToast) {
      toast.error(lastError, { id: 'editor-error' });
      lastErrorToast = lastError;
    } else if (!lastError) {
      lastErrorToast = '';
    }
  };

  const scheduleAutosave = () => {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      if (dirty) requestSave();
    }, 1500);
  };

  const scheduleUiRefresh = () => {
    if (uiRefreshTimer) clearTimeout(uiRefreshTimer);
    // Preview rendering can be heavy; debounce a bit so typing stays snappy.
    uiRefreshTimer = setTimeout(() => {
      uiRefreshTimer = null;
      rerenderPreview();
    }, 120);
  };

  const markDirty = () => {
    const wasDirty = dirty;
    editVersion += 1;
    dirty = true;
    if (!wasDirty && !dirtyToastShown) {
      toast.info(
        'Wijzigingen worden automatisch opgeslagen…',
        {
          id: 'save-status',
          durationMs: 60000,
        }
      );
      dirtyToastShown = true;
    }
    updatePills();
    scheduleAutosave();
  };

  const translatableKeysForType = (type) => {
    const def = SLIDE_TYPES?.[type];
    const fields = Array.isArray(def?.fields)
      ? def.fields
      : [];
    return fields
      .filter(
        (f) =>
          f &&
          (f.type === 'string' || f.type === 'markdown')
      )
      .map((f) => String(f.key || '').trim())
      .filter(Boolean);
  };

  const ensureLangVersion = (lang) => {
    const l = normalizeLang(lang);
    if (!l) return false;
    pres.i18n.versions =
      pres.i18n.versions &&
      typeof pres.i18n.versions === 'object'
        ? pres.i18n.versions
        : {};
    if (!pres.i18n.versions[l]) {
      pres.i18n.versions[l] = { title: '', slides: [] };
    }
    pres.i18n.versions[l].title =
      typeof pres.i18n.versions[l].title === 'string'
        ? pres.i18n.versions[l].title
        : '';
    pres.i18n.versions[l].slides = Array.isArray(
      pres.i18n.versions[l].slides
    )
      ? pres.i18n.versions[l].slides
      : [];
    return true;
  };

  const syncOtherLanguageStructureForSave = () => {
    const from = normalizeLang(pres?.i18n?.active) || 'nl';
    const to = otherLang(from);
    ensureLangVersion(from);
    // Only keep structure in sync if the target language version exists.
    if (!pres?.i18n?.versions?.[to]) return;
    ensureLangVersion(to);

    // Keep current buffers stored in i18n.versions
    pres.i18n.versions[from].title =
      typeof pres.title === 'string' ? pres.title : '';
    pres.i18n.versions[from].slides = Array.isArray(
      pres.slides
    )
      ? pres.slides
      : [];

    const srcSlides = pres.i18n.versions[from].slides;
    const tgtSlidesExisting = pres.i18n.versions[to].slides;
    const tgtById = new Map(
      tgtSlidesExisting
        .filter(
          (s) =>
            s &&
            typeof s === 'object' &&
            typeof s.id === 'string'
        )
        .map((s) => [s.id, s])
    );

    const nextTgtSlides = srcSlides.map((srcSlide) => {
      const sid = String(srcSlide?.id || '');
      const existing = sid ? tgtById.get(sid) : null;
      const translatable = new Set(
        translatableKeysForType(srcSlide?.type)
      );
      const base =
        existing && typeof existing === 'object'
          ? structuredClone(existing)
          : {
              id: sid,
              type: srcSlide?.type,
              // IMPORTANT: do NOT copy translatable fields from the source language into the target language.
              // For new slides, we want structure-only, with translatable fields empty.
              content: {},
              notes: '',
            };

      base.type = srcSlide?.type;
      base.notes =
        typeof base.notes === 'string' ? base.notes : '';
      base.content =
        base.content && typeof base.content === 'object'
          ? base.content
          : {};

      // Copy non-translatable parts from source for consistent visuals.
      const srcContent =
        srcSlide?.content &&
        typeof srcSlide.content === 'object'
          ? srcSlide.content
          : {};
      for (const [k, v] of Object.entries(srcContent)) {
        if (translatable.has(k)) continue;
        base.content[k] = structuredClone(v);
      }

      return base;
    });

    pres.i18n.versions[to].slides = nextTgtSlides;
  };

  const applyServerMeta = (updated) => {
    // Only apply server-enforced metadata; never overwrite local edits with a stale response.
    if (!updated || typeof updated !== 'object') return;
    if (typeof updated.modified === 'string')
      pres.modified = updated.modified;
    if (typeof updated.created === 'string')
      pres.created = updated.created;
    if (typeof updated.id === 'string')
      pres.id = updated.id;
    if (typeof updated.theme === 'string')
      pres.theme = updated.theme;
  };

  const requestSave = async () => {
    if (!dirty) return;
    if (saveInFlight) {
      saveQueued = true;
      return;
    }

    const dirtyBefore = dirty;
    const savingVersion = editVersion;
    saving = true;
    lastError = '';
    updatePills();
    toast.info('Wijzigingen opslaan…', {
      id: 'save-status',
      durationMs: 60000,
    });

    saveInFlight = (async () => {
      // Ensure server knows which language buffer is currently in pres.title/slides.
      pres.i18n =
        pres.i18n && typeof pres.i18n === 'object'
          ? pres.i18n
          : {};
      pres.i18n.active =
        pres.i18n.active === 'nl' ||
        pres.i18n.active === 'en-GB'
          ? pres.i18n.active
          : 'nl';
      // Single mode: keep dominant in sync for list previews/back-compat.
      pres.i18n.dominant = pres.i18n.active;

      // Ensure slide additions/moves exist in the other language too (structure only).
      try {
        syncOtherLanguageStructureForSave();
      } catch {
        // ignore (best-effort)
      }

      const payload = JSON.stringify(pres);
      const updated = await api(
        `/api/presentations/${id}`,
        {
          method: 'PUT',
          body: payload,
        }
      );
      applyServerMeta(updated);
      return updated;
    })();

    try {
      await saveInFlight;
      savedVersion = Math.max(savedVersion, savingVersion);
    } catch (e) {
      lastError = String(e.message || e);
      toast.error(`Opslaan mislukt: ${lastError}`, {
        id: 'save-status',
        durationMs: 8000,
      });
    } finally {
      saveInFlight = null;
      saving = false;

      dirty = editVersion > savedVersion;
      updatePills();

      if (dirtyBefore && !dirty && !lastError) {
        toast.success('Opgeslagen', {
          id: 'save-status',
          durationMs: 1600,
        });
        dirtyToastShown = false;
      }

      if (saveQueued || dirty) {
        saveQueued = false;
        requestSave();
      }
    }
  };

  const {
    publishEl: topbarPublish,
    exportEl: topbarExport,
    syncPublishUi,
    detach: detachDropdown,
  } = setupPublishExportDropdown({
    h,
    api,
    pres,
    id,
    requestSave,
    onError: (e) => {
      lastError = String(e?.message || e);
      updatePills();
    },
    root,
    openOverlayClosers,
  });
  detachTopbarDropdown = detachDropdown;

  const ensureVersionBuffers = (lang) => {
    pres.i18n.versions =
      pres.i18n.versions &&
      typeof pres.i18n.versions === 'object'
        ? pres.i18n.versions
        : {};
    return !!pres.i18n.versions[lang];
  };

  const setUrlLangParam = (lang) => {
    const next = normalizeLang(lang);
    if (!next) return;
    try {
      const u = new URL(location.href);
      u.searchParams.set('lang', next);
      history.replaceState(null, '', u.toString());
    } catch {
      // ignore
    }
  };

  const switchLanguageMode = async (
    nextLang,
    { onStatus } = {}
  ) => {
    const next = normalizeLang(nextLang);
    if (!next) return;
    if (next === pres.i18n.active) return;
    if (translateBusy) {
      onStatus?.('Bezig met vertalen…');
      return;
    }
    const prevSelectedSlideId = String(
      selectedSlideId || ''
    );
    if (dirty) {
      onStatus?.('Eerst opslaan…');
      await requestSave();
      if (dirty) {
        onStatus?.(
          'Kon niet opslaan; taal wisselen afgebroken.'
        );
        return;
      }
    }

    // No implicit creation: user must explicitly translate to create/fill a language.
    if (!ensureVersionBuffers(next)) {
      onStatus?.(
        next === 'nl'
          ? 'Nederlandse versie bestaat nog niet. Gebruik “Vertalen” om die te maken.'
          : 'English version does not exist yet. Use “Vertalen” to create it.'
      );
      return;
    }

    // Always fetch the authoritative language projection from the server when switching.
    // This avoids stale local buffers (especially when background translation updated the other lang).
    try {
      const refreshed = await api(
        `/api/presentations/${id}?lang=${encodeURIComponent(
          next
        )}`
      );
      pres.i18n = refreshed.i18n;
      pres.title = refreshed.title;
      pres.slides = refreshed.slides;
      pres.theme = refreshed.theme;
    } catch (e) {
      onStatus?.(String(e?.message || e));
      return;
    }

    pres.i18n.active = next;
    pres.i18n.dominant = next;
    pres.i18n.versions[next].title = pres.title;
    pres.i18n.versions[next].slides = pres.slides;
    if (topbarTitle) {
      topbarTitle.textContent = pres.title;
      topbarTitle.title = pres.title;
    }
    // Keep the same slide selected across language switches when possible.
    const sameSlideExists = prevSelectedSlideId
      ? (pres.slides || []).some(
          (s) => s?.id === prevSelectedSlideId
        )
      : false;
    selectedSlideId = sameSlideExists
      ? prevSelectedSlideId
      : pres.slides?.[0]?.id || null;
    setUrlLangParam(next);
    rerenderSlideList();
    rerenderEditor();
    rerenderPreview();
    syncLangUi();
    onStatus?.('');
  };

  const translateOtherLanguage = async ({
    onStatus,
  } = {}) => {
    const from = normalizeLang(pres.i18n.active) || 'nl';
    const to = otherLang(from);
    const overwrite = !!pres.i18n.versions?.[to];
    if (overwrite) {
      const ok = confirm(
        `De ${
          to === 'nl' ? 'Nederlandse' : 'Engelse (UK)'
        } versie bestaat al. Overschrijven?`
      );
      if (!ok) return;
    }
    if (dirty) {
      onStatus?.('Eerst opslaan…');
      await requestSave();
      if (dirty) {
        onStatus?.(
          'Kon niet opslaan; vertalen afgebroken.'
        );
        return;
      }
    }
    onStatus?.('Bezig met vertalen…');
    try {
      translateBusy = true;
      const backdrop = h('div', {
        class: 'modal-backdrop',
      });
      const modal = h('div', { class: 'modal' });
      modal.append(
        h('h2', { text: 'Vertalen…' }),
        h('div', {
          class: 'help',
          style: 'margin-top: 8px;',
          text: 'Even geduld. Je kunt de editor gebruiken zodra de vertaling klaar is.',
        })
      );
      backdrop.append(modal);
      root.append(backdrop);

      const resp = await api(
        `/api/presentations/${id}/translate`,
        {
          method: 'POST',
          body: JSON.stringify({
            from,
            to,
            overwrite,
            fillMissing: !overwrite,
          }),
        }
      );
      const updated = resp?.presentation;
      if (updated?.i18n) pres.i18n = updated.i18n;
      onStatus?.('Vertaling klaar.');
      try {
        backdrop.remove();
      } catch {}
    } catch (e) {
      onStatus?.(String(e?.message || e));
    } finally {
      translateBusy = false;
    }
  };

  const toastStatus = (msg) => {
    const m = String(msg || '').trim();
    if (!m) return;
    const lower = m.toLowerCase();
    if (lower.includes('klaar')) {
      toast.success(m, {
        id: 'editor-translate',
        durationMs: 2200,
      });
      return;
    }
    if (
      lower.includes('kon niet') ||
      lower.includes('afgebroken') ||
      lower.includes('error') ||
      lower.includes('failed')
    ) {
      toast.error(m, { id: 'editor-translate' });
      return;
    }
    toast.info(m, {
      id: 'editor-translate',
      durationMs: 5200,
    });
  };

  const langSeg = h('div', {
    class: 'sb-segmented is-toggle is-compact',
    title: 'Taalmodus (bewerken + presenteren)',
  });
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () =>
      switchLanguageMode('nl', {
        onStatus: toastStatus,
      }).catch((e) => {
        lastError = String(e?.message || e);
        updatePills();
      }),
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () =>
      switchLanguageMode('en-GB', {
        onStatus: toastStatus,
      }).catch((e) => {
        lastError = String(e?.message || e);
        updatePills();
      }),
  });
  langSeg.append(btnNl, btnEn);

  const btnTranslateOther = h('button', {
    class: 'btn btn-secondary',
    text: 'Vertalen',
    title:
      'Maak (of ververs) de andere taalversie zodat follow-along en wisselen klaar staan.',
    onclick: () =>
      translateOtherLanguage({
        onStatus: toastStatus,
      }).catch((e) => {
        lastError = String(e?.message || e);
        updatePills();
      }),
  });

  const syncLangUi = () => {
    const a = normalizeLang(pres?.i18n?.active) || 'nl';
    btnNl.classList.toggle('is-active', a === 'nl');
    btnEn.classList.toggle('is-active', a === 'en-GB');
  };

  // Title in topbar: truncated, clickable, opens modal.
  topbarTitle = h('button', {
    class: 'topbar-pres-title',
    type: 'button',
    text: pres.title,
    title: pres.title,
    onclick: () => openTitleModal({ mode: 'edit' }),
  });

  const topbar = h('div', { class: 'topbar' }, [
    h('button', {
      class: 'btn btn-secondary',
      text: '← Terug',
      onclick: () => nav?.('/app'),
    }),
    topbarTitle,
    langSeg,
    btnTranslateOther,
    h('div', { style: 'flex:1' }),
    topbarPublish,
    topbarExport,
    h('button', {
      class: 'btn btn-primary',
      text: 'Presenteren',
      onclick: () => {
        const idx = (pres.slides || []).findIndex(
          (s) => s.id === selectedSlideId
        );
        const slideId =
          idx >= 0 ? pres.slides[idx].id : null;
        const u = new URL(
          `/present/${id}`,
          location.origin
        );
        if (slideId) u.searchParams.set('slideId', slideId);
        if (
          pres?.i18n?.active === 'nl' ||
          pres?.i18n?.active === 'en-GB'
        )
          u.searchParams.set('lang', pres.i18n.active);
        window.open(
          u.pathname + u.search,
          '_blank',
          'noopener,noreferrer'
        );

        // If publish state changed elsewhere, keep UI consistent.
        try {
          syncPublishUi?.();
        } catch {
          // ignore
        }
      },
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Notes (QR)',
      title:
        'Maak/hergebruik een notes-sessie en toon de QR-code (vooraf, zonder te presenteren)',
      onclick: () => {
        if (notesSessionId) {
          const u = new URL(
            `/notes-join/${notesSessionId}`,
            location.origin
          );
          window.open(
            u.pathname + u.search,
            '_blank',
            'noopener,noreferrer'
          );
          return;
        }

        // Safari blocks popups if window.open happens after an await. Open a blank
        // tab synchronously, then navigate it once the session is ready.
        const w = window.open('about:blank', '_blank');
        try {
          if (w) w.opener = null;
        } catch {}

        ensureNotesSession()
          .then((sid) => {
            const u = new URL(
              `/notes-join/${sid}`,
              location.origin
            );
            const path = u.pathname + u.search;
            try {
              if (w && !w.closed) w.location.href = path;
              else
                window.open(
                  path,
                  '_blank',
                  'noopener,noreferrer'
                );
            } catch {
              // Last-resort: hard navigate the current tab.
              location.href = path;
            }
          })
          .catch((e) => {
            try {
              if (w && !w.closed) w.close();
            } catch {}
            // eslint-disable-next-line no-alert
            alert(String(e?.message || e));
          });
      },
    }),
  ]);
  shell.append(topbar);
  syncLangUi();

  // Warm the notes session in the background so the first click is instant.
  // Errors are non-fatal; the click handler can still retry.
  ensureNotesSession().catch(() => {});

  const left = h('div', { class: 'panel slides-panel' });
  const leftHeader = h('div', {
    class: 'row spread slides-panel-header',
  });
  leftHeader.append(
    h('h2', { text: 'Slides' }),
    h(
      'div',
      {
        class: 'row',
        style: 'gap:10px; align-items:center',
      },
      [
        h('button', {
          class: 'btn btn-primary',
          text: '+ Slide',
          onclick: () => {
            // Use the same insert modal as the inline "+" buttons between slides.
            openSlideTypeModal({
              afterSlideId: selectedSlideId,
            });
          },
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: 'AI toevoegen…',
          onclick: () => openAiAppendWizard(),
        }),
      ]
    )
  );
  left.append(leftHeader);
  const leftScroll = h('div', { class: 'panel-scroll' });

  const closeDrawer = () => {
    slideDrawerOpen = false;
    slideDrawerAfterId = null;
    drawerEl.classList.remove('is-open');
    drawerEl.style.display = 'none';
  };

  const maybeAssignRandomBg = (slide) => {
    // Back-compat: if title slides support bgImage, pick a random stock background.
    if (slide?.type !== 'title-slide') return;
    if (
      !slide?.content ||
      typeof slide.content !== 'object'
    )
      return;
    if (!('bgImage' in slide.content)) return;
    const current = String(
      slide.content?.bgImage || ''
    ).trim();
    if (current) return;
    const pool = TITLE_BG_PRESETS;
    slide.content.bgImage =
      pool[Math.floor(Math.random() * pool.length)];
  };

  const insertSlide = (type, { afterSlideId } = {}) => {
    // This slide is managed automatically (kept right after title-slide)
    // and is not meant to be inserted manually.
    if (type === 'follow-invite-slide') return;
    const s = makeNewSlide(type, SLIDE_TYPES, {
      lang: pres?.i18n?.active,
    });
    maybeAssignRandomBg(s);
    const slides = pres.slides || [];
    let insertIdx = slides.length;
    if (afterSlideId == null) insertIdx = 0;
    else {
      const afterIdx = slides.findIndex(
        (x) => x.id === afterSlideId
      );
      insertIdx =
        afterIdx >= 0 ? afterIdx + 1 : slides.length;
    }
    slides.splice(insertIdx, 0, s);
    selectedSlideId = s.id;
    markDirty();
    rerenderSlideList();
    rerenderEditor();
    rerenderPreview();

    // Keep user oriented: ensure the newly inserted slide is visible in the list.
    requestAnimationFrame(() => {
      const active = slideListEl.querySelector(
        '.list-item.is-active'
      );
      active?.scrollIntoView?.({ block: 'nearest' });
    });
  };

  const drawerEl = h('div', {
    class: 'slide-add-drawer',
    style: 'display:none',
  });
  const drawerHeader = h('div', {
    class: 'row spread',
    style: 'align-items:center',
  });
  drawerHeader.append(
    h('div', {
      class: 'slide-add-title',
      text: 'Slide toevoegen',
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => closeDrawer(),
    })
  );
  const drawerBody = h('div', { class: 'slide-add' });
  drawerEl.append(drawerHeader, drawerBody);

  const slideListEl = h('div', { class: 'list' });
  left.append(drawerEl);
  leftScroll.append(slideListEl);
  left.append(leftScroll);

  const openSlideDrawer = ({ afterSlideId } = {}) => {
    slideDrawerOpen = true;
    slideDrawerAfterId =
      typeof afterSlideId === 'undefined'
        ? selectedSlideId
        : afterSlideId;
    drawerEl.style.display = '';
    drawerEl.classList.add('is-open');
    renderSlideTypePicker(drawerBody, {
      afterSlideId: slideDrawerAfterId,
      onPicked: () => closeDrawer(),
    });
  };

  const openAiAppendWizard = () =>
    openAiAppendWizardModal({
      root,
      pres,
      getSelectedSlideId: () => selectedSlideId,
      setSelectedSlideId: (v) => {
        selectedSlideId = v;
      },
      markDirty,
      rerenderSlideList,
      rerenderEditor: () => rerenderEditor(),
      rerenderPreview,
      api,
      h,
    });

  const iconStyleForType = (type) => {
    if (String(type || '').startsWith('stock-'))
      return 'background: rgba(212, 230, 0, 0.18); border-color: rgba(212, 230, 0, 0.28); color: rgba(255, 255, 255, 0.92);';
    if (type === 'chapter-title-slide')
      return 'background: rgba(56, 92, 92, 0.22); border-color: rgba(56, 92, 92, 0.3); color: rgba(255, 255, 255, 0.92);';
    if (type === 'card-stack-slide')
      return 'background: rgba(142, 168, 162, 0.18); border-color: rgba(142, 168, 162, 0.26); color: rgba(255, 255, 255, 0.92);';
    if (
      type === 'image-slide' ||
      type === 'image-text-slide'
    )
      return 'background: rgba(120, 160, 255, 0.16); border-color: rgba(120, 160, 255, 0.24); color: rgba(255, 255, 255, 0.92);';
    if (type === 'split-partner-title-slide')
      return 'background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.18); color: rgba(255, 255, 255, 0.92);';
    return 'background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.92);';
  };

  const renderAddGroup = (
    mount,
    title,
    defs,
    { onPick } = {}
  ) => {
    if (!defs.length) return;
    mount.append(
      h('div', {
        class: 'help slide-add-group-title',
        text: title,
      })
    );
    const grid = h('div', { class: 'slide-add-grid' });
    for (const q of defs) {
      if (!SLIDE_TYPES[q.type]) continue;
      grid.append(
        h(
          'button',
          {
            class: 'btn slide-add-btn',
            onclick: () => {
              onPick?.(q.type);
            },
            title: SLIDE_TYPES[q.type]?.label || q.type,
          },
          [
            h('span', {
              class:
                'slide-add-icon' +
                (q.type === 'title-slide'
                  ? ' is-title'
                  : ''),
              text: q.icon,
              style: iconStyleForType(q.type),
            }),
            h('span', {
              class: 'slide-add-label',
              text: q.label,
            }),
          ]
        )
      );
    }
    mount.append(grid);
  };

  const coreDefs = [
    { type: 'content-slide', icon: '≡', label: 'Inhoud' },
    { type: 'lijstje-slide', icon: '•', label: 'Lijstje' },
    {
      type: 'chapter-title-slide',
      icon: '§',
      label: 'Sectie',
    },
    { type: 'quote-slide', icon: '❝', label: 'Citaat' },
    {
      type: 'image-text-slide',
      icon: '▥',
      label: 'Img + tekst',
    },
    { type: 'image-slide', icon: '▣', label: 'Afbeelding' },
    { type: 'title-slide', icon: 'T', label: 'Titel' },
  ];
  const renderSlideTypePicker = (
    mount,
    { afterSlideId, onPicked } = {}
  ) => {
    mount.innerHTML = '';

    const onPick = (type) => {
      insertSlide(type, { afterSlideId });
      onPicked?.();
    };

    const hiddenTypes = new Set(
      Array.isArray(theme?.hiddenSlideTypes)
        ? theme.hiddenSlideTypes
        : []
    );
    const nonInsertableTypes = new Set([
      'follow-invite-slide',
    ]);

    renderAddGroup(mount, 'Kern', coreDefs, { onPick });

    const stockTypes = Object.keys(SLIDE_TYPES)
      .filter((t) => !hiddenTypes.has(t))
      .filter((t) => !nonInsertableTypes.has(t))
      .filter((t) => String(t).startsWith('stock-'))
      .sort((a, b) =>
        String(SLIDE_TYPES[a]?.label || a).localeCompare(
          String(SLIDE_TYPES[b]?.label || b)
        )
      );
    const stockDefs = stockTypes.map((t) => ({
      type: t,
      icon: '★',
      label: SLIDE_TYPES[t]?.label || t,
    }));
    renderAddGroup(mount, 'Standaard', stockDefs, {
      onPick,
    });

    const used = new Set([
      ...coreDefs.map((d) => d.type),
      ...stockTypes,
    ]);
    const otherTypes = Object.keys(SLIDE_TYPES)
      .filter((t) => !hiddenTypes.has(t))
      .filter((t) => !nonInsertableTypes.has(t))
      .filter((t) => !used.has(t))
      .sort((a, b) =>
        String(SLIDE_TYPES[a]?.label || a).localeCompare(
          String(SLIDE_TYPES[b]?.label || b)
        )
      );

    const pinnedTopDefs = [
      {
        type: 'card-stack-slide',
        icon: '▤',
        label: '4 kaarten',
      },
      {
        type: 'icon-card-grid-slide',
        icon: '☷',
        label: 'Iconen kaarten',
      },
    ].filter((d) => SLIDE_TYPES[d.type]);

    // Requested ordering: Payoff last, Partner split second-to-last.
    const pinnedTailDefs = [
      {
        type: 'split-partner-title-slide',
        icon: '⎘',
        label: 'Partner split',
      },
      { type: 'payoff-slide', icon: '●', label: 'Payoff' },
    ].filter((d) => SLIDE_TYPES[d.type]);
    const pinnedSet = new Set(
      [...pinnedTopDefs, ...pinnedTailDefs].map(
        (d) => d.type
      )
    );
    const otherDefs = [
      ...otherTypes
        .filter((t) => !pinnedSet.has(t))
        .map((t) => ({
          type: t,
          icon: '+',
          label: SLIDE_TYPES[t]?.label || t,
        })),
      ...pinnedTopDefs,
      ...pinnedTailDefs,
    ];
    renderAddGroup(mount, 'Overig', otherDefs, { onPick });
  };

  // Drawer contents are re-rendered on open so it always inserts at the intended location.

  const openSlideTypeModal = ({ afterSlideId } = {}) => {
    closeDrawer();

    const slides = pres.slides || [];
    const afterIdx =
      afterSlideId == null
        ? -1
        : slides.findIndex((s) => s.id === afterSlideId);
    const a = afterIdx >= 0 ? afterIdx + 1 : 0;
    const b = Math.min(slides.length, a + 1);
    const locationText =
      afterSlideId == null
        ? 'Invoegen aan het begin'
        : b <= slides.length - 1
        ? `Invoegen tussen slide ${a} en ${b}`
        : `Invoegen na slide ${a}`;

    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', { class: 'modal' });
    const header = h('div', {
      class: 'row spread',
      style: 'align-items:center',
    });
    const title = h('div', {
      class: 'slide-add-title',
      text: 'Slide invoegen',
    });
    const closeBtn = h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => close(),
    });
    header.append(title, closeBtn);

    const hint = h('div', {
      class: 'help',
      text: locationText,
    });
    const body = h('div', { class: 'slide-add' });

    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };

    const close = () => {
      try {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
      } finally {
        openOverlayClosers.delete(close);
      }
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    renderSlideTypePicker(body, {
      afterSlideId,
      onPicked: () => close(),
    });

    modal.append(header, hint, body);
    backdrop.append(modal);
    root.append(backdrop);
    openOverlayClosers.add(close);
    document.addEventListener('keydown', onKey);
  };

  const middle = h('div', { class: 'panel editor-panel' });
  middle.append(h('h2', { text: 'Bewerken' }));
  const editorMount = h('div');
  const middleScroll = h('div', { class: 'panel-scroll' });
  middleScroll.append(editorMount);
  middle.append(middleScroll);

  const preview = h('div', {
    class: 'panel preview-panel',
  });
  let rerenderPreviewLightbox = null;
  const openPreviewLightbox = () => {
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
    if (!slide) return;

    const unlockScroll = lockDocumentScroll();
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', {
      class: 'modal preview-lightbox-modal',
    });

    const header = h('div', {
      class: 'row spread',
      style: 'align-items:center; gap:10px;',
    });
    const title = h('div', {
      class: 'slide-add-title',
      text: 'Voorbeeld (groot)',
    });
    const closeBtn = h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => close(),
    });
    header.append(title, closeBtn);

    const body = h('div', {
      class: 'preview-lightbox-body',
    });
    const bigThumb = h('div', {
      class: 'thumb preview-lightbox-thumb',
    });
    body.append(bigThumb);

    const detachBigThumbScale = attachThumbScale(bigThumb, {
      virtualWidth: 1600,
    });

    const rerender = () => {
      const s = pres.slides.find(
        (x) => x.id === selectedSlideId
      );
      bigThumb.innerHTML = '';
      if (!s) return;
      bigThumb.append(renderSlideElement(s, { theme }));
    };
    rerender();
    rerenderPreviewLightbox = rerender;

    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };

    const close = () => {
      try {
        document.removeEventListener('keydown', onKey);
        rerenderPreviewLightbox = null;
        detachBigThumbScale();
        backdrop.remove();
      } finally {
        try {
          unlockScroll();
        } catch {
          // ignore
        }
        openOverlayClosers.delete(close);
      }
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    // Close when clicking anywhere in the modal *except* the slide itself.
    // This includes the header area around "Voorbeeld (groot)" and padding.
    modal.addEventListener('click', (e) => {
      if (!bigThumb.contains(e.target)) close();
    });

    modal.append(header, body);
    backdrop.append(modal);
    root.append(backdrop);
    openOverlayClosers.add(close);
    document.addEventListener('keydown', onKey);
  };

  const previewHeader = h('div', {
    class: 'row spread preview-panel-header',
    style: 'align-items:center; gap:10px;',
  });
  previewHeader.append(h('h2', { text: 'Voorbeeld' }));
  const zoomIcon = h('img', {
    class: 'preview-zoom-icon',
    alt: '',
    src: phosphorIconUrl('magnifying-glass'),
  });
  const zoomBtn = h('button', {
    class: 'preview-zoom-btn',
    title: 'Open voorbeeld groter',
    onclick: () => openPreviewLightbox(),
  });
  zoomBtn.append(zoomIcon);
  previewHeader.append(zoomBtn);
  preview.append(previewHeader);
  const previewScroll = h('div', {
    class: 'panel-scroll preview-panel-scroll',
  });
  const thumb = h('div', {
    class: 'thumb is-clickable-preview',
    title: 'Klik om het voorbeeld groter te bekijken',
  });
  thumb.addEventListener('click', (e) => {
    // Avoid opening when selecting/copying text inside the rendered slide.
    if (e.defaultPrevented) return;
    openPreviewLightbox();
  });
  const previewNotes = h('div', {
    class: 'preview-notes stack',
  });
  const previewNotesHeader = h('div', {
    class: 'field-label',
    text: 'Presentator-notities',
  });
  const previewNotesHelp = h('div', {
    class: 'help',
    text: 'Wordt opgeslagen per slide.',
  });
  const previewNotesTa = h('textarea', {
    class: 'form-input preview-notes-input',
    placeholder:
      "Tekst die je hier schrijft wordt weergegeven op je mobiel. Klik op 'Notes (QR)' om een QR-code te tonen voor je mobiel.",
  });
  previewNotesTa.addEventListener('input', () => {
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
    if (!slide) return;
    slide.notes = previewNotesTa.value;
    markDirty();
  });
  previewNotes.append(
    previewNotesHeader,
    previewNotesHelp,
    previewNotesTa
  );
  const previewActions = h('div', {
    class: 'row preview-actions',
    style: 'justify-content:flex-end; gap:10px;',
  });
  previewActions.append(
    h('button', {
      class: 'btn preview-logout-btn',
      text: 'Uitloggen',
      title: 'Uitloggen',
      onclick: async () => {
        await logout();
        nav?.('/login');
      },
    })
  );
  previewScroll.append(
    thumb,
    h('div', {
      class: 'help',
      text: 'Het voorbeeld werkt live terwijl je typt.',
    }),
    previewNotes,
    previewActions
  );
  preview.append(previewScroll);
  detachThumbScale = attachThumbScale(thumb, {
    virtualWidth: 1600,
  });

  const layout = h('div', { class: 'layout' }, [
    left,
    middle,
    preview,
  ]);
  shell.append(layout);
  root.append(shell);

  // If this was created via "Nieuw maken", prompt once to set a title.
  try {
    const shouldPrompt =
      sessionStorage.getItem(newTitleKey) === '1' &&
      String(pres.title || '').trim() ===
        'Untitled presentation';
    if (shouldPrompt) openTitleModal({ mode: 'new' });
  } catch {
    // ignore
  }

  // Slide list + drag/drop + keyboard selection
  const slideListApi = setupSlideList({
    h,
    slideListEl,
    pres,
    getSelectedSlideId: () => selectedSlideId,
    setSelectedSlideId: (v) => {
      selectedSlideId = v;
    },
    SLIDE_TYPES,
    renderSlideElement: (s, opts) =>
      renderSlideElement(s, { ...(opts || {}), theme }),
    markDirty,
    rerenderEditor: () => rerenderEditor(),
    rerenderPreview: () => rerenderPreview(),
    onRequestInsert: ({ afterSlideId } = {}) =>
      openSlideTypeModal({ afterSlideId }),
  });
  rerenderSlideList = slideListApi.rerenderSlideList;
  updateSelectedSlideListItem =
    slideListApi.updateSelectedSlideListItem;
  detachSlideListKeys = slideListApi.detach;

  const openImageLibrary = (opts) =>
    openImageLibraryPicker({
      ...opts,
      user,
      api,
      h,
      root,
      openOverlayClosers,
    });

  const fieldRenderers = createFieldRenderers({
    h,
    api,
    user,
    BACKGROUNDS,
    theme,
    openImageLibraryPicker: openImageLibrary,
    readFileAsDataUrl,
    markDirty,
    scheduleUiRefresh,
    rerenderEditor: () => rerenderEditor(),
    updateSelectedSlideListItem,
  });

  const openTranslateSlideModal = async ({
    slideId,
  } = {}) => {
    const sid = String(slideId || '').trim();
    if (!sid) return;
    const targetLang =
      normalizeLang(pres?.i18n?.active) || 'nl';
    const sourceLang = otherLang(targetLang);
    const slide = (pres.slides || []).find(
      (s) => s?.id === sid
    );
    if (!slide) return;
    const srcVersion = pres?.i18n?.versions?.[sourceLang];
    const srcSlide = Array.isArray(srcVersion?.slides)
      ? srcVersion.slides.find((s) => s?.id === sid)
      : null;
    if (!srcSlide) {
      toast.info(
        sourceLang === 'nl'
          ? 'Bronversie (NL) ontbreekt voor deze slide. Gebruik “Vertalen” om die te maken.'
          : 'Source version (EN) is missing for this slide. Use “Vertalen” to create it.',
        { id: 'slide-translate', durationMs: 2600 }
      );
      return;
    }

    const keys = translatableKeysForType(slide?.type);
    const srcContent =
      srcSlide?.content &&
      typeof srcSlide.content === 'object'
        ? srcSlide.content
        : {};
    const fields = {};
    for (const k of keys) {
      const v = srcContent[k];
      if (typeof v === 'string' && v.trim()) fields[k] = v;
    }
    if (Object.keys(fields).length === 0) {
      toast.info(
        'Geen brontekst gevonden om te vertalen op deze slide.',
        {
          id: 'slide-translate',
          durationMs: 2200,
        }
      );
      return;
    }

    let translations = {};
    try {
      const resp = await api(
        `/api/presentations/${id}/translate/fields`,
        {
          method: 'POST',
          body: JSON.stringify({
            from: sourceLang,
            to: targetLang,
            fields,
          }),
        }
      );
      translations =
        resp?.translations &&
        typeof resp.translations === 'object'
          ? resp.translations
          : {};
    } catch (e) {
      toast.error(String(e?.message || e), {
        id: 'slide-translate',
      });
      return;
    }

    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', {
      class: 'modal',
      style: 'max-width: 880px;',
    });
    const unlockScroll = lockDocumentScroll();

    const close = () => {
      try {
        unlockScroll?.();
      } catch {}
      try {
        backdrop.remove();
      } finally {
        openOverlayClosers.delete(close);
      }
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    const header = h('div', {
      class: 'row spread',
      style: 'align-items:center',
    });
    header.append(
      h('h2', {
        text:
          targetLang === 'nl'
            ? 'Vul slide (vertaling) → NL'
            : 'Fill slide (translation) → EN',
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Sluiten',
        onclick: () => close(),
      })
    );

    const hint = h('div', {
      class: 'help',
      style: 'margin-bottom: 10px;',
      text:
        targetLang === 'nl'
          ? 'Preview van de vertaling. Klik “Toepassen” om deze (NL) slide te vullen vanuit de andere taal.'
          : 'Preview of the translation. Click “Apply” to fill this (EN) slide from the other language.',
    });

    const def = SLIDE_TYPES?.[slide?.type];
    const labelForKey = (k) => {
      const f = Array.isArray(def?.fields)
        ? def.fields.find((x) => x?.key === k)
        : null;
      return String(f?.label || k);
    };

    const list = h('div', {
      class: 'stack',
      style: 'gap:12px; margin-top: 10px;',
    });
    for (const k of keys) {
      if (!(k in fields)) continue;
      const fromText = String(fields[k] || '');
      const toText =
        typeof translations?.[k] === 'string'
          ? translations[k]
          : '';
      list.append(
        h(
          'div',
          {
            class: 'stack',
            style:
              'padding:12px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.16);',
          },
          [
            h('div', {
              class: 'field-label',
              text: labelForKey(k),
            }),
            h('div', {
              class: 'help',
              text:
                sourceLang === 'nl'
                  ? 'NL (bron)'
                  : 'EN (source)',
            }),
            h('div', {
              style: 'white-space: pre-wrap;',
              text: fromText,
            }),
            h('div', {
              class: 'help',
              style: 'margin-top: 8px;',
              text:
                targetLang === 'nl'
                  ? 'NL (doel)'
                  : 'EN (target)',
            }),
            h('div', {
              style: 'white-space: pre-wrap;',
              text: toText || '—',
            }),
          ]
        )
      );
    }

    const btnRow = h('div', {
      class: 'row',
      style:
        'gap:10px; justify-content:flex-end; margin-top: 14px;',
    });
    const btnApply = h('button', {
      class: 'btn btn-primary',
      text: 'Toepassen',
    });
    btnApply.addEventListener('click', async () => {
      try {
        for (const [k, v] of Object.entries(translations)) {
          if (typeof v !== 'string') continue;
          slide.content[k] = v;
        }

        markDirty();
        rerenderEditor();
        rerenderPreview();
        await requestSave();
        close();
        toast.success('Slide gevuld.', {
          id: 'slide-translate',
          durationMs: 1800,
        });
      } catch (e) {
        toast.error(String(e?.message || e), {
          id: 'slide-translate',
        });
      }
    });
    btnRow.append(btnApply);

    modal.append(header, hint, list, btnRow);
    backdrop.append(modal);
    root.append(backdrop);
    openOverlayClosers.add(close);
  };

  const openTranslateFieldModal = async ({
    slideId,
    key,
  } = {}) => {
    const sid = String(slideId || '').trim();
    const k = String(key || '').trim();
    if (!sid || !k) return;
    const targetLang =
      normalizeLang(pres?.i18n?.active) || 'nl';
    const sourceLang = otherLang(targetLang);
    const slide = (pres.slides || []).find(
      (s) => s?.id === sid
    );
    if (!slide) return;
    const srcVersion = pres?.i18n?.versions?.[sourceLang];
    const srcSlide = Array.isArray(srcVersion?.slides)
      ? srcVersion.slides.find((s) => s?.id === sid)
      : null;
    if (!srcSlide) {
      toast.info(
        sourceLang === 'nl'
          ? 'Bronversie (NL) ontbreekt voor deze slide. Gebruik “Vertalen” om die te maken.'
          : 'Source version (EN) is missing for this slide. Use “Vertalen” to create it.',
        { id: 'field-translate', durationMs: 2600 }
      );
      return;
    }

    const def = SLIDE_TYPES?.[slide?.type];
    const f = Array.isArray(def?.fields)
      ? def.fields.find((x) => x?.key === k)
      : null;
    const fieldLabel = String(f?.label || k);

    const srcContent =
      srcSlide?.content &&
      typeof srcSlide.content === 'object'
        ? srcSlide.content
        : {};
    const srcText =
      typeof srcContent?.[k] === 'string'
        ? srcContent[k]
        : '';
    if (!String(srcText || '').trim()) {
      toast.info(
        'Brontaal veld is leeg; niets om te vertalen.',
        {
          id: 'field-translate',
          durationMs: 1800,
        }
      );
      return;
    }

    let translated = '';
    try {
      const resp = await api(
        `/api/presentations/${id}/translate/fields`,
        {
          method: 'POST',
          body: JSON.stringify({
            from: sourceLang,
            to: targetLang,
            fields: { [k]: srcText },
          }),
        }
      );
      translated =
        typeof resp?.translations?.[k] === 'string'
          ? resp.translations[k]
          : '';
    } catch (e) {
      toast.error(String(e?.message || e), {
        id: 'field-translate',
      });
      return;
    }

    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', {
      class: 'modal',
      style: 'max-width: 820px;',
    });
    const unlockScroll = lockDocumentScroll();

    const close = () => {
      try {
        unlockScroll?.();
      } catch {}
      try {
        backdrop.remove();
      } finally {
        openOverlayClosers.delete(close);
      }
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    const header = h('div', {
      class: 'row spread',
      style: 'align-items:center',
    });
    header.append(
      h('h2', {
        text:
          targetLang === 'nl'
            ? `Vul veld (vertaling) → NL`
            : `Fill field (translation) → EN`,
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Sluiten',
        onclick: () => close(),
      })
    );

    const hint = h('div', {
      class: 'help',
      style: 'margin-bottom: 10px;',
      text:
        targetLang === 'nl'
          ? `Vul alleen “${fieldLabel}” (NL) met een vertaling vanuit de andere taal.`
          : `Fill only “${fieldLabel}” (EN) with a translation from the other language.`,
    });

    const card = h(
      'div',
      {
        class: 'stack',
        style:
          'padding:12px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.16);',
      },
      [
        h('div', {
          class: 'field-label',
          text: fieldLabel,
        }),
        h('div', {
          class: 'help',
          text:
            sourceLang === 'nl'
              ? 'NL (bron)'
              : 'EN (source)',
        }),
        h('div', {
          style: 'white-space: pre-wrap;',
          text: srcText,
        }),
        h('div', {
          class: 'help',
          style: 'margin-top: 8px;',
          text:
            targetLang === 'nl'
              ? 'NL (doel)'
              : 'EN (target)',
        }),
        h('div', {
          style: 'white-space: pre-wrap;',
          text: translated || '—',
        }),
      ]
    );

    const btnRow = h('div', {
      class: 'row',
      style:
        'gap:10px; justify-content:flex-end; margin-top: 14px;',
    });
    const btnApply = h('button', {
      class: 'btn btn-primary',
      text: 'Toepassen',
    });
    btnApply.addEventListener('click', async () => {
      try {
        slide.content[k] = translated;

        markDirty();
        rerenderEditor();
        rerenderPreview();
        await requestSave();
        close();
        toast.success('Veld gevuld.', {
          id: 'field-translate',
          durationMs: 1600,
        });
      } catch (e) {
        toast.error(String(e?.message || e), {
          id: 'field-translate',
        });
      }
    });
    btnRow.append(btnApply);

    modal.append(header, hint, card, btnRow);
    backdrop.append(modal);
    root.append(backdrop);
    openOverlayClosers.add(close);
  };

  rerenderEditor = createRerenderEditor({
    h,
    editorMount,
    pres,
    SLIDE_TYPES,
    getSelectedSlideId: () => selectedSlideId,
    setSelectedSlideId: (v) => {
      selectedSlideId = v;
    },
    markDirty,
    rerenderSlideList,
    rerenderPreview: () => rerenderPreview(),
    scheduleUiRefresh,
    updateSelectedSlideListItem,
    PARTNER_LOGOS,
    fieldRenderers,
    onTranslateSlide: ({ slideId }) =>
      openTranslateSlideModal({ slideId }),
    onTranslateField: ({ slideId, key }) =>
      openTranslateFieldModal({ slideId, key }),
  });

  rerenderPreview = () => {
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
    mountSlideInto(thumb, slide, { theme });
    if (!slide) return;
    if (typeof rerenderPreviewLightbox === 'function') {
      try {
        rerenderPreviewLightbox();
      } catch {
        // ignore
      }
    }

    // Only sync notes when the selected slide changes (avoid clobbering caret/focus).
    if (lastNotesSlideId !== slide.id) {
      lastNotesSlideId = slide.id;
      previewNotesTa.value = slide.notes || '';
    }
  };

  rerenderSlideList();
  rerenderEditor();
  rerenderPreview();
  updatePills();

  // Autosave is idle-debounced (scheduled by markDirty()).
  window.addEventListener(
    'beforeunload',
    (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    },
    { once: true }
  );
  window.addEventListener(
    'popstate',
    () => {
      if (autosaveTimer) clearTimeout(autosaveTimer);
      detachThumbScale();
    },
    { once: true }
  );

  // Allow app router to unmount this view cleanly.
  return () => {
    try {
      for (const close of Array.from(openOverlayClosers)) {
        try {
          close();
        } catch {
          // ignore
        }
      }
      openOverlayClosers.clear();
      cleanupSlideRuntimes(thumb);
      if (autosaveTimer) clearTimeout(autosaveTimer);
      if (uiRefreshTimer) clearTimeout(uiRefreshTimer);
      detachThumbScale();
      detachTopbarDropdown();
      detachSlideListKeys();
    } catch {
      // ignore
    }
  };
}
