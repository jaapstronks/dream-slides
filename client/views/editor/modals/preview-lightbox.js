export function createPreviewLightbox({
  h,
  root,
  pres,
  theme,
  lockDocumentScroll,
  attachThumbScale,
  renderSlideElement,
  openOverlayClosers,
  getSelectedSlideId,
} = {}) {
  let rerenderPreviewLightbox = null;

  const rerenderIfOpen = () => {
    if (typeof rerenderPreviewLightbox !== 'function') return;
    try {
      rerenderPreviewLightbox();
    } catch {
      // ignore
    }
  };

  const open = () => {
    const selectedSlideId = getSelectedSlideId?.();
    const slide = (pres?.slides || []).find(
      (s) => s?.id === selectedSlideId
    );
    if (!slide) return;

    const unlockScroll = lockDocumentScroll?.();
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
      const sid = getSelectedSlideId?.();
      const s = (pres?.slides || []).find((x) => x?.id === sid);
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
          unlockScroll?.();
        } catch {
          // ignore
        }
        openOverlayClosers?.delete(close);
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
    openOverlayClosers?.add(close);
    document.addEventListener('keydown', onKey);
  };

  return { open, rerenderIfOpen };
}


