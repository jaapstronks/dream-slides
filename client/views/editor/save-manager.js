import { t } from '../../lib/ui-i18n.js';

export function createSaveManager({
  api,
  toast,
  pres,
  id,
  SLIDE_TYPES,
  normalizeLang,
  otherLang,
  onConflict,
} = {}) {
  let dirty = false;
  let saving = false;
  let lastError = '';
  let lastErrorToast = '';
  let dirtyToastShown = false;
  let autosaveTimer = null;
  let blockedByConflict = false;

  let editVersion = 0;
  let savedVersion = 0;
  let saveInFlight = null;
  let saveQueued = false;

  const setLastError = (e) => {
    lastError = String(e?.message || e || '');
    updatePills();
  };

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

  const translatableKeysForType = (type) => {
    const def = SLIDE_TYPES?.[type];
    const fields = Array.isArray(def?.fields) ? def.fields : [];
    return fields
      .filter(
        (f) => f && (f.type === 'string' || f.type === 'markdown')
      )
      .map((f) => String(f.key || '').trim())
      .filter(Boolean);
  };

  const ensureLangVersion = (lang) => {
    const l = normalizeLang(lang);
    if (!l) return false;
    pres.i18n.versions =
      pres.i18n.versions && typeof pres.i18n.versions === 'object'
        ? pres.i18n.versions
        : {};
    if (!pres.i18n.versions[l]) {
      pres.i18n.versions[l] = { title: '', slides: [] };
    }
    pres.i18n.versions[l].title =
      typeof pres.i18n.versions[l].title === 'string'
        ? pres.i18n.versions[l].title
        : '';
    pres.i18n.versions[l].slides = Array.isArray(pres.i18n.versions[l].slides)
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
    pres.i18n.versions[from].slides = Array.isArray(pres.slides)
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
      base.notes = typeof base.notes === 'string' ? base.notes : '';
      base.content =
        base.content && typeof base.content === 'object'
          ? base.content
          : {};

      // Copy non-translatable parts from source for consistent visuals.
      const srcContent =
        srcSlide?.content && typeof srcSlide.content === 'object'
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
    if (typeof updated.modified === 'string') pres.modified = updated.modified;
    if (typeof updated.created === 'string') pres.created = updated.created;
    if (typeof updated.id === 'string') pres.id = updated.id;
    if (typeof updated.theme === 'string') pres.theme = updated.theme;
    if (typeof updated.revision === 'number') pres.revision = updated.revision;
    else if (typeof updated.revision === 'string' && updated.revision.trim())
      pres.revision = Number(updated.revision) || pres.revision;
    if (typeof updated.updatedBy === 'string') pres.updatedBy = updated.updatedBy;
    if (typeof updated.scope === 'string') pres.scope = updated.scope;
  };

  const markDirty = () => {
    const wasDirty = dirty;
    editVersion += 1;
    dirty = true;
    if (!wasDirty && !dirtyToastShown) {
      toast.info(
        t('editor.save.autosaveEnabled', 'Changes are saved automatically…'),
        {
        id: 'save-status',
        durationMs: 60000,
        }
      );
      dirtyToastShown = true;
    }
    updatePills();
    // If we're blocked by a conflict, don't keep retrying. User must reload.
    if (!blockedByConflict) scheduleAutosave();
  };

  const requestSave = async () => {
    if (!dirty) return;
    if (blockedByConflict) return;
    if (saveInFlight) {
      saveQueued = true;
      return;
    }

    const dirtyBefore = dirty;
    const savingVersion = editVersion;
    saving = true;
    lastError = '';
    updatePills();
    toast.info(t('editor.save.saving', 'Saving changes…'), {
      id: 'save-status',
      durationMs: 60000,
    });

    saveInFlight = (async () => {
      // Ensure server knows which language buffer is currently in pres.title/slides.
      pres.i18n = pres.i18n && typeof pres.i18n === 'object' ? pres.i18n : {};
      pres.i18n.active =
        pres.i18n.active === 'nl' || pres.i18n.active === 'en-GB'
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
      const updated = await api(`/api/presentations/${id}`, {
        method: 'PUT',
        headers: {
          'If-Match': String(Number(pres?.revision) || 1),
        },
        body: payload,
      });
      applyServerMeta(updated);
      return updated;
    })();

    try {
      await saveInFlight;
      savedVersion = Math.max(savedVersion, savingVersion);
    } catch (e) {
      // Conflict: someone else saved a newer version. Stop autosave spam and ask user to reload.
      if (Number(e?.statusCode) === 409) {
        blockedByConflict = true;
        lastError = t(
          'editor.save.conflict',
          'Conflict: this presentation was changed elsewhere. Reload to continue.'
        );
        toast.error(lastError, { id: 'save-status', durationMs: 12000 });
        try {
          onConflict?.(e);
        } catch {
          // ignore
        }
      } else {
      lastError = String(e.message || e);
      toast.error(
        t('editor.save.failed', 'Save failed: {error}', { error: lastError }),
        {
        id: 'save-status',
        durationMs: 8000,
        }
      );
      }
    } finally {
      saveInFlight = null;
      saving = false;

      dirty = editVersion > savedVersion;
      updatePills();

      if (dirtyBefore && !dirty && !lastError) {
        toast.success(t('editor.save.saved', 'Saved'), {
          id: 'save-status',
          durationMs: 1600,
        });
        dirtyToastShown = false;
      }

      // Only retry immediately if edits happened WHILE we were saving.
      // If the save failed (e.g. validation error), do NOT loop forever.
      // The next user edit will schedule another autosave attempt.
      if (saveQueued) {
        saveQueued = false;
        if (!blockedByConflict) requestSave();
      }
    }
  };

  const cancelAutosave = () => {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = null;
  };

  return {
    markDirty,
    requestSave,
    updatePills,
    setLastError,
    cancelAutosave,
    isDirty: () => dirty,
    isSaving: () => saving,
    getLastError: () => lastError,
    isBlockedByConflict: () => blockedByConflict,
  };
}


