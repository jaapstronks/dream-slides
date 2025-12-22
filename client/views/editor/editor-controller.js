import { api } from '../../lib/api.js';
import { toast } from '../../lib/toast.js';
import { h } from '../../lib/dom.js';
import { attachThumbScale, attachThumbScaleContain } from '../../lib/thumb-scale.js';
import {
  cleanupSlideRuntimes,
  mountSlideInto,
  renderSlideElement,
} from '../../lib/slide-render.js';
import { lockDocumentScroll } from './editor-utils.js';
import { setupPublishExportDropdown } from './publish-export.js';
import { openAiAppendWizard as openAiAppendWizardModal } from './ai-append.js';
import {
  openImageLibraryPicker,
  readFileAsDataUrl,
} from './image-library-picker.js';
import { createFieldRenderers } from './fields.js';
import { setupSlideList } from './slide-list.js';
import { createRerenderEditor } from './editor-form.js';
import { createPreviewPanel } from './preview-panel.js';
import { createEditorTopbar } from './topbar.js';
import { createSlidesPanel } from './slides-panel.js';
import { createSaveManager } from './save-manager.js';
import { openTitleModal as openTitleModalImpl } from './modals/title-modal.js';
import { openTranslateSlideModal as openTranslateSlideModalImpl } from './modals/translate-slide-modal.js';
import { openTranslateFieldModal as openTranslateFieldModalImpl } from './modals/translate-field-modal.js';
import { openConflictModal as openConflictModalImpl } from './modals/conflict-modal.js';
import { normalizeLang, otherLang } from '../../lib/i18n.js';
import { phosphorIconUrl } from '../../../shared/phosphor-icons.js';
import {
  createNotesSessionEnsurer,
  createSlidesCollapsedPreference,
  createPreviewCollapsedPreference,
} from './bootstrap.js';
import { loadEditorModel } from './load-editor-model.js';
import { attachEditorLifecycle } from './editor-lifecycle.js';
import { getFeatures } from '../../lib/features.js';
import { attachPresentationPresenceLock } from './presence-lock.js';

export async function createEditorController({
  root,
  id,
  nav,
  user,
} = {}) {
  if (!root) throw new Error('createEditorController: root is required');
  if (!id) throw new Error('createEditorController: id is required');
  const features = getFeatures() || {};

  // UI preference: allow collapsing the slide list for more editor space.
  const slidesCollapsedPref = createSlidesCollapsedPreference({
    storageKey: 'ps:slides-collapsed',
  });
  slidesCollapsedPref.loadInitial();

  // UI preference: allow collapsing the preview pane for more editor space.
  const previewCollapsedPref = createPreviewCollapsedPreference({
    storageKey: 'ps:preview-collapsed',
  });
  previewCollapsedPref.loadInitial();

  const {
    startUrl,
    pres,
    theme,
    SLIDE_TYPES,
    PARTNER_LOGOS,
    BACKGROUNDS,
    newTitleKey,
  } = await loadEditorModel({ id, api });

  let selectedSlideId = pres.slides?.[0]?.id || null;
  let uiRefreshTimer = null;
  let detachThumbScale = () => {};
  let detachTopbarDropdown = () => {};
  let detachTopbar = () => {};
  let detachSlideListKeys = () => {};
  let detachLifecycle = () => {};
  let detachPresenceLock = () => {};
  let detachFindShortcut = () => {};

  // Open overlays register a close() here so cleanup can safely close them.
  const openOverlayClosers = new Set();
  let conflictModalShown = false;

  const saveManager = createSaveManager({
    api,
    toast,
    pres,
    id,
    SLIDE_TYPES,
    normalizeLang,
    otherLang,
    onConflict: (err) => {
      if (conflictModalShown) return;
      conflictModalShown = true;
      openConflictModalImpl({
        h,
        root,
        pres,
        conflictDetails: err?.details || null,
        openOverlayClosers,
      });
    },
  });
  const markDirty = saveManager.markDirty;
  const requestSave = saveManager.requestSave;
  const updatePills = saveManager.updatePills;

  const notesSession = createNotesSessionEnsurer({
    api,
    presentationId: id,
  });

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

  const openTitleModal = ({ mode = 'edit' } = {}) =>
    openTitleModalImpl({
      h,
      root,
      pres,
      setTitle,
      openOverlayClosers,
      newTitleKey,
      mode,
    });

  const scheduleUiRefresh = () => {
    if (uiRefreshTimer) clearTimeout(uiRefreshTimer);
    // Preview rendering can be heavy; debounce a bit so typing stays snappy.
    uiRefreshTimer = setTimeout(() => {
      uiRefreshTimer = null;
      rerenderPreview();
    }, 120);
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

  // Placeholders filled in after view setup.
  let rerenderSlideList = () => {};
  let rerenderEditor = () => {};
  let rerenderPreview = () => {};
  let updateSelectedSlideListItem = () => {};
  let lastNotesSlideId = null;

  const {
    publishEl: topbarPublish,
    syncPublishUi,
    detach: detachDropdown,
  } = setupPublishExportDropdown({
    h,
    api,
    pres,
    id,
    requestSave,
    onError: (e) => saveManager.setLastError(e),
    root,
    openOverlayClosers,
  });
  detachTopbarDropdown = detachDropdown;

  const topbarApi = createEditorTopbar({
    h,
    api,
    toast,
    root,
    nav,
    pres,
    id,
    requestSave,
    isDirty: saveManager.isDirty,
    getSelectedSlideId: () => selectedSlideId,
    setSelectedSlideId: (v) => {
      selectedSlideId = v;
    },
    rerenderSlideList: () => rerenderSlideList(),
    rerenderEditor: () => rerenderEditor(),
    rerenderPreview: () => rerenderPreview(),
    openTitleModal,
    ensureNotesSession: notesSession.ensureNotesSession,
    getNotesSessionId: notesSession.getNotesSessionId,
    onError: (e) => saveManager.setLastError(e),
    normalizeLang,
    otherLang,
    topbarPublishEl: topbarPublish,
    syncPublishUi,
    openOverlayClosers,
    markDirty,
    setPresenceText: (setter) => {
      // Wire editor runtime presence updates into the topbar slot.
      detachPresenceLock = attachPresentationPresenceLock({
        api,
        id,
        onPresenceText: (t) => setter?.(t),
      });
    },
  });
  topbarTitle = topbarApi.topbarTitleEl;
  detachTopbar = topbarApi.detach || (() => {});
  shell.append(topbarApi.topbarEl);

  const slidesPanel = createSlidesPanel({
    h,
    root,
    pres,
    user,
    api,
    features,
    theme,
    SLIDE_TYPES,
    markDirty,
    rerenderSlideList: () => rerenderSlideList(),
    rerenderEditor: () => rerenderEditor(),
    rerenderPreview: () => rerenderPreview(),
    getSelectedSlideId: () => selectedSlideId,
    setSelectedSlideId: (v) => {
      selectedSlideId = v;
    },
    openOverlayClosers,
    openAiAppendWizardModal,
    isSlidesCollapsed: () =>
      document.documentElement.classList.contains('is-slides-collapsed'),
    setSlidesCollapsed: (collapsed) => {
      slidesCollapsedPref.set(collapsed);
      // Keep list-derived UI (like tooltips) in sync with the mode.
      try {
        rerenderSlideList();
      } catch {
        // ignore
      }
    },
  });
  const left = slidesPanel.leftEl;
  const slideListEl = slidesPanel.slideListEl;
  const openSlideTypeModal = slidesPanel.openSlideTypeModal;

  const middle = h('div', { class: 'panel editor-panel' });
  middle.append(h('h2', { text: 'Bewerken' }));
  const editorMount = h('div', { class: 'editor-mount' });
  const middleScroll = h('div', { class: 'panel-scroll' });
  middleScroll.append(editorMount);
  middle.append(middleScroll);

  const previewPanel = createPreviewPanel({
    h,
    root,
    pres,
    theme,
    phosphorIconUrl,
    lockDocumentScroll,
    attachThumbScale,
    attachThumbScaleContain,
    renderSlideElement,
    openOverlayClosers,
    getSelectedSlideId: () => selectedSlideId,
    markDirty,
    nav,
    isPreviewCollapsed: () =>
      document.documentElement.classList.contains('is-preview-collapsed'),
    setPreviewCollapsed: (collapsed) => previewCollapsedPref.set(collapsed),
  });
  const preview = previewPanel.previewEl;
  const thumb = previewPanel.thumbEl;
  const previewNotesTa = previewPanel.previewNotesTa;
  detachThumbScale = previewPanel.detachThumbScale;

  const layout = h('div', { class: 'layout' }, [left, middle, preview]);
  shell.append(layout);
  root.append(shell);

  // In-editor shortcut: Cmd/Ctrl+F focuses the slide search (without clobbering
  // the browser find while typing inside a text field).
  try {
    const onFindKey = (e) => {
      try {
        const key = String(e?.key || '').toLowerCase();
        const isFind = key === 'f' && (e?.metaKey || e?.ctrlKey);
        if (!isFind) return;
        const t = e?.target;
        const tag = String(t?.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (t?.isContentEditable) return;
        e.preventDefault();
        slidesPanel?.focusSearch?.();
      } catch {
        // ignore
      }
    };
    window.addEventListener('keydown', onFindKey);
    detachFindShortcut = () => window.removeEventListener('keydown', onFindKey);
  } catch {
    // ignore
  }

  // If this was created via "Nieuw maken", prompt once to set a title.
  try {
    const shouldPrompt =
      sessionStorage.getItem(newTitleKey) === '1' &&
      String(pres.title || '').trim() === 'Untitled presentation';
    if (shouldPrompt) openTitleModal({ mode: 'new' });
  } catch {
    // ignore
  }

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
    getSearchQuery: () => slidesPanel?.getSearchQuery?.() || '',
    onAfterSelectSlide: ({ slideId, query } = {}) => {
      const q = String(query || '').trim();
      if (!q) return;
      const slide = (pres?.slides || []).find((s) => s?.id === slideId);
      if (!slide) return;

      const qLower = q.toLowerCase();
      const notes = String(slide?.notes || '');
      const notesIdx = notes.toLowerCase().indexOf(qLower);
      if (notesIdx >= 0) {
        try {
          previewNotesTa?.focus?.();
          previewNotesTa?.setSelectionRange?.(notesIdx, notesIdx + q.length);
          previewNotesTa?.scrollIntoView?.({ block: 'nearest' });
        } catch {
          // ignore
        }
        return;
      }

      // Generic fallback: find the first matching input/textarea in the edit pane.
      try {
        const fields = Array.from(
          editorMount.querySelectorAll('input.form-input, textarea.form-input')
        );
        for (const el of fields) {
          const val = String(el?.value || '');
          const idx = val.toLowerCase().indexOf(qLower);
          if (idx < 0) continue;
          el.focus?.();
          try {
            el.setSelectionRange?.(idx, idx + q.length);
          } catch {
            // Some inputs don't support selectionRange.
          }
          el.scrollIntoView?.({ block: 'nearest' });
          return;
        }
      } catch {
        // ignore
      }
    },
  });
  const rawRerenderSlideList = slideListApi.rerenderSlideList;
  rerenderSlideList = () => {
    const stats = rawRerenderSlideList?.();
    try {
      slidesPanel?.setSearchStats?.(stats);
    } catch {
      // ignore
    }
    return stats;
  };
  updateSelectedSlideListItem = slideListApi.updateSelectedSlideListItem;
  detachSlideListKeys = slideListApi.detach;

  const openImageLibrary = (opts) =>
    openImageLibraryPicker({
      ...opts,
      user,
      api,
      h,
      root,
      openOverlayClosers,
      features,
    });

  const fieldRenderers = createFieldRenderers({
    h,
    api,
    user,
    features,
    BACKGROUNDS,
    theme,
    openImageLibraryPicker: openImageLibrary,
    readFileAsDataUrl,
    markDirty,
    scheduleUiRefresh,
    rerenderEditor: () => rerenderEditor(),
    updateSelectedSlideListItem,
  });

  const openTranslateSlideModal = ({ slideId } = {}) =>
    openTranslateSlideModalImpl({
      slideId,
      h,
      api,
      id,
      pres,
      SLIDE_TYPES,
      toast,
      root,
      lockDocumentScroll,
      openOverlayClosers,
      normalizeLang,
      otherLang,
      translatableKeysForType,
      markDirty,
      rerenderEditor,
      rerenderPreview,
      requestSave,
    });

  const openTranslateFieldModal = ({ slideId, key } = {}) =>
    openTranslateFieldModalImpl({
      slideId,
      key,
      h,
      api,
      id,
      pres,
      SLIDE_TYPES,
      toast,
      root,
      lockDocumentScroll,
      openOverlayClosers,
      normalizeLang,
      otherLang,
      markDirty,
      rerenderEditor,
      rerenderPreview,
      requestSave,
    });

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
    const slide = pres.slides.find((s) => s.id === selectedSlideId);
    mountSlideInto(thumb, slide, { theme });
    if (!slide) return;
    previewPanel.rerenderLightboxIfOpen();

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

  detachLifecycle = attachEditorLifecycle({
    saveManager,
    detachThumbScale: () => detachThumbScale(),
  });

  const detach = () => {
    try {
      detachLifecycle();
      try {
        detachPresenceLock();
      } catch {
        // ignore
      }
      for (const close of Array.from(openOverlayClosers)) {
        try {
          close();
        } catch {
          // ignore
        }
      }
      openOverlayClosers.clear();
      cleanupSlideRuntimes(thumb);
      saveManager.cancelAutosave();
      if (uiRefreshTimer) clearTimeout(uiRefreshTimer);
      detachThumbScale();
      detachTopbar();
      detachTopbarDropdown();
      detachSlideListKeys();
      detachFindShortcut();
      // Keep the collapsed preference persisted, but don't leak the class outside the editor.
      slidesCollapsedPref.clearClass();
      previewCollapsedPref.clearClass();
    } catch {
      // ignore
    }
  };

  return { detach, pres, theme, SLIDE_TYPES };
}


