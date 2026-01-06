import { lockDocumentScroll } from '../editor-utils.js';
import { t } from '../../../lib/ui-i18n.js';
import { createImageLibraryGrid } from './grid.js';
import { createImageLibraryDetail } from './detail.js';
import { createImageLibraryUpload } from './upload.js';

// Re-export for backward compatibility
export { readFileAsDataUrl } from './utils.js';

/**
 * Opens the image library picker modal
 * @param {Object} options - Picker options
 */
export function openImageLibraryPicker({
  title = t('imageLibrary.title', 'Library'),
  allowCaptionCredit = false,
  onPick,
  user,
  api,
  h,
  root,
  openOverlayClosers,
  features,
  context = null,
} = {}) {
  const flags = features && typeof features === 'object' ? features : {};
  const uploadsDisabled = !!flags.disableUploads;
  const canAiAlt = !flags.disableAi && !!flags.aiAltText;

  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal image-library-modal' });

  const unlockScroll = lockDocumentScroll();
  let closed = false;
  let busy = false;
  let items = [];
  let activeTag = '';

  const close = () => {
    if (closed) return;
    closed = true;
    unlockScroll();
    openOverlayClosers?.delete?.(close);
    backdrop.remove();
  };
  openOverlayClosers?.add?.(close);

  // Header
  const header = h('div', { class: 'row spread' });
  header.append(
    h('h2', { text: title }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('common.close', 'Close'),
      onclick: () => close(),
    })
  );

  // Status line
  const status = h('div', { class: 'help ui-status-line' });
  const setStatus = (text) => {
    status.textContent = String(text || '');
  };

  const setBusy = (v) => {
    busy = v;
    gridComponent.setDisabled(busy);
  };

  // Credit checkbox
  const creditRow = h('label', { class: 'row' });
  const creditCb = h('input', { type: 'checkbox' });
  creditCb.checked = true;
  creditRow.append(
    creditCb,
    h('div', {
      class: 'help',
      text: t(
        'imageLibrary.creditAutoFill',
        "Auto-fill caption with 'Photo: <photographer>' (only if caption is empty)"
      ),
    })
  );

  // Grid component
  const gridComponent = createImageLibraryGrid({
    h,
    items: () => items,
    onSelectItem: (it) => detailComponent.show(it),
    getActiveTag: () => activeTag,
    setActiveTag: (tag) => {
      activeTag = tag;
    },
  });

  // Detail component
  const detailComponent = createImageLibraryDetail({
    h,
    api,
    user,
    items: () => items,
    canAiAlt,
    context,
    onPick,
    onClose: close,
    onItemUpdated: (updated) => {
      items = items.map((x) => (x?.id === updated?.id ? updated : x));
      gridComponent.renderTagFilters();
    },
    onItemDeleted: (id) => {
      items = items.filter((x) => x?.id !== id);
      gridComponent.renderTagFilters();
      gridComponent.renderGrid();
    },
    allowCaptionCredit,
    creditCb,
    setStatus,
    setBusy,
  });

  // Upload component
  const uploadComponent = createImageLibraryUpload({
    h,
    api,
    user,
    items: () => items,
    canAiAlt,
    context,
    uploadsDisabled,
    onPick,
    onClose: close,
    onItemCreated: (created) => {
      items = [created, ...items];
      gridComponent.renderGrid();
    },
    onShowDetail: (it) => detailComponent.show(it),
    allowCaptionCredit,
    creditCb,
    setStatus,
    setBusy,
  });

  // List wrapper (contains search, filters, grid, upload)
  const listWrap = h('div', {});
  listWrap.append(
    gridComponent.searchField,
    gridComponent.filtersRow,
    gridComponent.grid,
    uploadComponent.element
  );

  // Wire up show/hide between list and detail
  const showList = () => {
    detailComponent.hide();
    listWrap.hidden = false;
    setStatus('');
  };

  // Override detail hide to show list
  const originalHide = detailComponent.hide;
  detailComponent.hide = () => {
    originalHide();
    listWrap.hidden = false;
  };

  // Override detail show to hide list
  const originalShow = detailComponent.show;
  detailComponent.show = (it) => {
    listWrap.hidden = true;
    originalShow(it);
  };

  // Load data
  const load = async () => {
    setBusy(true);
    setStatus(t('imageLibrary.loading', 'Loading library…'));
    try {
      const resp = await api('/api/image-library');
      items = Array.isArray(resp?.items) ? resp.items : [];
      setStatus(t('imageLibrary.count', '{count} items', { count: items.length }));
      gridComponent.renderTagFilters();
      gridComponent.renderGrid();

      // If detail was open before reload, restore it
      const activeId = detailComponent.getActiveId();
      if (activeId) {
        const cur = items.find((x) => x?.id === activeId);
        if (cur) detailComponent.show(cur);
        else showList();
      }
    } catch (e) {
      setStatus(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  // Assemble modal
  modal.append(header, status, listWrap, detailComponent.element);
  if (allowCaptionCredit) modal.append(creditRow);
  backdrop.append(modal);

  // Event handlers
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

  // Mount and initialize
  root.append(backdrop);
  gridComponent.focus();
  load();
}
