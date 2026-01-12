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
import { openImageKitPicker } from './imagekit-picker.js';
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
import { createEditorTitleController } from './title-controller.js';
import { attachEditorFindShortcut } from './find-shortcut.js';
import { translatableKeysForType } from './translatable.js';
import { focusSearchHitInEditor } from './search-focus.js';
import { createOverlayRegistry } from './overlays.js';
import { createResponsiveDrawers } from './responsive-drawers.js';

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

  const initialSlideId =
    startUrl?.searchParams?.get?.('slideId') ||
    startUrl?.searchParams?.get?.('s') ||
    '';
  const shouldScrollSelectionOnLoad = !!initialSlideId;
  let selectedSlideId = pres.slides?.[0]?.id || null;
  if (initialSlideId && Array.isArray(pres?.slides)) {
    const exists = pres.slides.some((s) => s?.id === initialSlideId);
    if (exists) selectedSlideId = initialSlideId;
  }
  let uiRefreshTimer = null;
  let detachThumbScale = () => {};
  let detachTopbarDropdown = () => {};
  let detachTopbar = () => {};
  let detachSlideListKeys = () => {};
  let detachLifecycle = () => {};
  let detachPresenceLock = () => {};
  let detachFindShortcut = () => {};
  let detachResponsiveDrawers = () => {};

  const { openOverlayClosers, closeAll: closeAllOverlays } = createOverlayRegistry();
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

  const titleCtl = createEditorTitleController({
    pres,
    markDirty,
    requestSave,
    onTitleChanged: (next) => {
      if (!topbarTitle) return;
      topbarTitle.textContent = next;
      topbarTitle.title = next;
    },
  });
  const setTitle = titleCtl.setTitle;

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

  const translatableKeysForSlideType = (type) =>
    translatableKeysForType({ SLIDE_TYPES, type });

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
    toast,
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
  const openSlideLibraryModal = slidesPanel.openSlideLibraryModal;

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

  // Responsive drawers for narrow viewports (slides drawer + preview sheet)
  const responsiveDrawers = createResponsiveDrawers({ h, root: shell });
  detachResponsiveDrawers = responsiveDrawers.detach;

  detachFindShortcut = attachEditorFindShortcut({
    focusSearch: () => slidesPanel?.focusSearch?.(),
  });

  // If this was created via "Nieuw maken", prompt once to set a title.
  titleCtl.maybePromptNewTitle({ newTitleKey, openTitleModal });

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
      focusSearchHitInEditor({
        query,
        slideId,
        pres,
        editorMount,
        previewNotesTa,
      });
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

  const openImageKit = (opts) =>
    openImageKitPicker({
      ...opts,
      api,
      h,
      root,
      openOverlayClosers,
    });

  const fieldRenderers = createFieldRenderers({
    h,
    api,
    user,
    features,
    BACKGROUNDS,
    theme,
    pres,
    normalizeLang,
    otherLang,
    openImageLibraryPicker: openImageLibrary,
    openImageKitPicker: openImageKit,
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
      translatableKeysForType: translatableKeysForSlideType,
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
    api,
    toast,
    openSlideLibraryModal,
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
  if (shouldScrollSelectionOnLoad) {
    requestAnimationFrame(() => {
      try {
        const active = slideListEl?.querySelector?.('.list-item.is-active');
        active?.scrollIntoView?.({ block: 'nearest' });
      } catch {
        // ignore
      }
    });
  }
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
      closeAllOverlays();
      cleanupSlideRuntimes(thumb);
      saveManager.cancelAutosave();
      if (uiRefreshTimer) clearTimeout(uiRefreshTimer);
      detachThumbScale();
      detachTopbar();
      detachTopbarDropdown();
      detachSlideListKeys();
      detachFindShortcut();
      detachResponsiveDrawers();
      // Keep the collapsed preference persisted, but don't leak the class outside the editor.
      slidesCollapsedPref.clearClass();
      previewCollapsedPref.clearClass();
    } catch {
      // ignore
    }
  };

  return { detach, pres, theme, SLIDE_TYPES };
}


