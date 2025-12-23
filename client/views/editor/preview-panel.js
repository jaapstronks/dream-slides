import { createPreviewLightbox } from './modals/preview-lightbox.js';
import { createSlideNotesModal } from './modals/slide-notes-modal.js';

export function createPreviewPanel({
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
  getSelectedSlideId,
  markDirty,
  nav,
  isPreviewCollapsed,
  setPreviewCollapsed,
} = {}) {
  const preview = h('div', { class: 'panel preview-panel' });

  const previewLightbox = createPreviewLightbox({
    h,
    root,
    pres,
    theme,
    lockDocumentScroll,
    attachThumbScale,
    attachThumbScaleContain,
    renderSlideElement,
    openOverlayClosers,
    getSelectedSlideId,
  });
  const openPreviewLightbox = () => previewLightbox.open();

  let openNotesModal = () => {};

  const previewHeader = h('div', {
    class: 'row spread preview-panel-header',
  });
  previewHeader.append(h('h2', { text: 'Voorbeeld' }));

  const updateCollapseBtn = (btn) => {
    const collapsed = isPreviewCollapsed?.() ?? false;
    // Preview is on the right: collapse moves right, expand moves left.
    btn.textContent = collapsed ? '◀' : '▶';
    btn.title = collapsed ? 'Voorbeeld uitklappen' : 'Voorbeeld inklappen';
  };
  const collapseBtn = h('button', {
    class: 'btn btn-secondary preview-collapse-btn',
    text: isPreviewCollapsed?.() ? '◀' : '▶',
    title: isPreviewCollapsed?.() ? 'Voorbeeld uitklappen' : 'Voorbeeld inklappen',
    onclick: () => {
      const next = !(isPreviewCollapsed?.() ?? false);
      setPreviewCollapsed?.(next);
      updateCollapseBtn(collapseBtn);
    },
  });

  const zoomIcon = h('img', {
    class: 'preview-zoom-icon',
    alt: '',
    src: phosphorIconUrl('magnifying-glass'),
  });
  const zoomBtn = h('button', {
    class: 'preview-icon-btn preview-zoom-btn',
    title: 'Open voorbeeld groter',
    onclick: () => openPreviewLightbox(),
  });
  zoomBtn.append(zoomIcon);

  const notesIcon = h('img', {
    class: 'preview-notes-icon',
    alt: '',
    src: phosphorIconUrl('file-text'),
  });
  const notesBtn = h('button', {
    class: 'preview-icon-btn preview-notes-btn',
    title: 'Presentator-notities bewerken',
    onclick: () => openNotesModal(),
  });
  notesBtn.append(notesIcon);

  const headerActions = h('div', { class: 'row preview-panel-actions' });
  headerActions.append(collapseBtn, notesBtn, zoomBtn);
  previewHeader.append(headerActions);
  preview.append(previewHeader);

  const previewScroll = h('div', { class: 'panel-scroll preview-panel-scroll' });
  const previewStage = h('div', { class: 'preview-stage' });
  const thumb = h('div', {
    class: 'thumb is-clickable-preview',
    title: 'Klik om het voorbeeld groter te bekijken',
  });
  thumb.addEventListener('click', (e) => {
    // Avoid opening when selecting/copying text inside the rendered slide.
    if (e.defaultPrevented) return;
    openPreviewLightbox();
  });
  previewStage.append(thumb);

  const previewNotes = h('div', { class: 'preview-notes stack' });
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
    const sid = getSelectedSlideId?.();
    const slide = (pres?.slides || []).find((s) => s?.id === sid);
    if (!slide) return;
    slide.notes = previewNotesTa.value;
    markDirty?.();
  });
  previewNotes.append(previewNotesHeader, previewNotesHelp, previewNotesTa);

  const notesModal = createSlideNotesModal({
    h,
    root,
    pres,
    lockDocumentScroll,
    openOverlayClosers,
    getSelectedSlideId,
    markDirty,
    onNotesChanged: (v) => {
      // Keep the inline textarea in sync even if edits happen via the modal
      // (important: the controller only refreshes notes on slide change).
      try {
        previewNotesTa.value = String(v ?? '');
      } catch {
        // ignore
      }
    },
  });
  openNotesModal = () => notesModal.open();

  const previewNotesWrap = h('div', { class: 'preview-notes-wrap' });
  previewNotesWrap.append(
    h('div', {
      class: 'help',
      text: 'Het voorbeeld werkt live terwijl je typt.',
    }),
    previewNotes
  );

  previewScroll.append(
    previewStage,
    previewNotesWrap
  );
  preview.append(previewScroll);

  const detachThumbScale = attachThumbScaleContain(thumb, {
    virtualWidth: 1600,
    virtualHeight: 900,
    containerEl: previewStage,
    padding: 0,
  });

  return {
    previewEl: preview,
    thumbEl: thumb,
    previewNotesTa,
    detachThumbScale,
    rerenderLightboxIfOpen: () => previewLightbox.rerenderIfOpen(),
  };
}


