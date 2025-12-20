import { createPreviewLightbox } from './modals/preview-lightbox.js';

export function createPreviewPanel({
  h,
  root,
  pres,
  theme,
  phosphorIconUrl,
  lockDocumentScroll,
  attachThumbScale,
  renderSlideElement,
  openOverlayClosers,
  getSelectedSlideId,
  markDirty,
  logout,
  nav,
} = {}) {
  const preview = h('div', { class: 'panel preview-panel' });

  const previewLightbox = createPreviewLightbox({
    h,
    root,
    pres,
    theme,
    lockDocumentScroll,
    attachThumbScale,
    renderSlideElement,
    openOverlayClosers,
    getSelectedSlideId,
  });
  const openPreviewLightbox = () => previewLightbox.open();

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

  const previewScroll = h('div', { class: 'panel-scroll preview-panel-scroll' });
  const thumb = h('div', {
    class: 'thumb is-clickable-preview',
    title: 'Klik om het voorbeeld groter te bekijken',
  });
  thumb.addEventListener('click', (e) => {
    // Avoid opening when selecting/copying text inside the rendered slide.
    if (e.defaultPrevented) return;
    openPreviewLightbox();
  });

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

  const previewActions = h('div', {
    class: 'row preview-actions',
    style: 'justify-content:flex-end; gap:10px;',
  });
  previewActions.append(
    h('button', {
      class: 'btn btn-secondary btn-logout preview-logout-btn',
      text: 'Uitloggen',
      title: 'Uitloggen',
      onclick: async () => {
        await logout?.();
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

  const detachThumbScale = attachThumbScale(thumb, { virtualWidth: 1600 });

  return {
    previewEl: preview,
    thumbEl: thumb,
    previewNotesTa,
    detachThumbScale,
    rerenderLightboxIfOpen: () => previewLightbox.rerenderIfOpen(),
  };
}


