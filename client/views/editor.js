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
import { lockDocumentScroll } from './editor/editor-utils.js';
import { setupPublishExportDropdown } from './editor/publish-export.js';
import { openAiAppendWizard as openAiAppendWizardModal } from './editor/ai-append.js';
import {
  openImageLibraryPicker,
  readFileAsDataUrl,
} from './editor/image-library-picker.js';
import { createFieldRenderers } from './editor/fields.js';
import { setupSlideList } from './editor/slide-list.js';
import { createRerenderEditor } from './editor/editor-form.js';
import { createPreviewPanel } from './editor/preview-panel.js';
import { createEditorTopbar } from './editor/topbar.js';
import { createSlidesPanel } from './editor/slides-panel.js';
import { createSaveManager } from './editor/save-manager.js';
import { openTitleModal as openTitleModalImpl } from './editor/modals/title-modal.js';
import { openTranslateSlideModal as openTranslateSlideModalImpl } from './editor/modals/translate-slide-modal.js';
import { openTranslateFieldModal as openTranslateFieldModalImpl } from './editor/modals/translate-field-modal.js';
import { normalizeLang, otherLang } from '../lib/i18n.js';
import { phosphorIconUrl } from '../../shared/phosphor-icons.js';
import { loadThemeById } from '../lib/theme.js';

export async function renderEditor(
  root,
  id,
  { nav, user } = {}
) {
  // UI preference: allow collapsing the slide list for more editor space.
  const SLIDES_COLLAPSED_KEY = 'ps:slides-collapsed';
  const applySlidesCollapsed = (collapsed) => {
    document.documentElement.classList.toggle(
      'is-slides-collapsed',
      Boolean(collapsed)
    );
  };
  try {
    applySlidesCollapsed(
      localStorage.getItem(SLIDES_COLLAPSED_KEY) === '1'
    );
  } catch {
    // ignore storage failures
  }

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
  let uiRefreshTimer = null;
  let detachThumbScale = () => {};
  let detachTopbarDropdown = () => {};

  // Open overlays register a close() here so cleanup can safely close them.
  const openOverlayClosers = new Set();

  const saveManager = createSaveManager({
    api,
    toast,
    pres,
    id,
    SLIDE_TYPES,
    normalizeLang,
    otherLang,
  });
  const markDirty = saveManager.markDirty;
  const requestSave = saveManager.requestSave;
  const updatePills = saveManager.updatePills;

  // Placeholders filled in after view setup.
  let rerenderSlideList = () => {};
  let rerenderEditor = () => {};
  let rerenderPreview = () => {};
  let updateSelectedSlideListItem = () => {};
  let detachSlideListKeys = () => {};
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
    ensureNotesSession,
    getNotesSessionId: () => notesSessionId,
    onError: (e) => saveManager.setLastError(e),
    normalizeLang,
    otherLang,
    topbarPublishEl: topbarPublish,
    topbarExportEl: topbarExport,
    syncPublishUi,
    openOverlayClosers,
    markDirty,
  });
  topbarTitle = topbarApi.topbarTitleEl;
  shell.append(topbarApi.topbarEl);

  const slidesPanel = createSlidesPanel({
    h,
    root,
    pres,
    user,
    api,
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
    // Expose the preference hook so the slides panel can toggle collapse.
    isSlidesCollapsed: () =>
      document.documentElement.classList.contains(
        'is-slides-collapsed'
      ),
    setSlidesCollapsed: (collapsed) => {
      try {
        localStorage.setItem(
          SLIDES_COLLAPSED_KEY,
          collapsed ? '1' : '0'
        );
      } catch {
        // ignore
      }
      applySlidesCollapsed(collapsed);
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
  const editorMount = h('div');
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
    renderSlideElement,
    openOverlayClosers,
    getSelectedSlideId: () => selectedSlideId,
    markDirty,
    logout,
    nav,
  });
  const preview = previewPanel.previewEl;
  const thumb = previewPanel.thumbEl;
  const previewNotesTa = previewPanel.previewNotesTa;
  detachThumbScale = previewPanel.detachThumbScale;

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
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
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

  // Autosave is idle-debounced (scheduled by markDirty()).
  window.addEventListener(
    'beforeunload',
    (e) => {
      if (saveManager.isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    },
    { once: true }
  );
  window.addEventListener(
    'popstate',
    () => {
      saveManager.cancelAutosave();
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
      saveManager.cancelAutosave();
      if (uiRefreshTimer) clearTimeout(uiRefreshTimer);
      detachThumbScale();
      detachTopbarDropdown();
      detachSlideListKeys();
      // Keep the collapsed preference persisted, but don't leak the class outside the editor.
      document.documentElement.classList.remove(
        'is-slides-collapsed'
      );
    } catch {
      // ignore
    }
  };
}
