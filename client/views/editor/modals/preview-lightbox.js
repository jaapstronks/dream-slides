import { t } from '../../../lib/ui-i18n.js';

export function createPreviewLightbox({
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
    const backdrop = h('div', { class: 'modal-backdrop ps-modal-overlay' });
    const modal = h('div', {
      class: 'modal ps-modal preview-lightbox-modal',
    });

    const header = h('div', { class: 'ps-modal-header' });
    const title = h('h2', {
      text: t('editor.preview.largeTitle', 'Preview (large)'),
    });
    const closeBtn = h(
      'button',
      {
        class: 'btn btn-secondary btn-icon ps-modal-close',
        type: 'button',
        'aria-label': t('common.close', 'Close'),
        onclick: () => close(),
      },
      [
        h(
          'svg',
          {
            width: '16',
            height: '16',
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '2',
          },
          [h('path', { d: 'M18 6L6 18M6 6l12 12' })]
        ),
      ]
    );
    header.append(title, closeBtn);

    const body = h('div', { class: 'ps-modal-body preview-lightbox-body' });
    const stage = h('div', { class: 'preview-lightbox-stage' });
    const bigThumb = h('div', {
      class: 'thumb preview-lightbox-thumb',
    });
    stage.append(bigThumb);
    body.append(stage);

    const detachBigThumbScale =
      typeof attachThumbScaleContain === 'function'
        ? attachThumbScaleContain(bigThumb, {
            virtualWidth: 1600,
            virtualHeight: 900,
            containerEl: stage,
          })
        : attachThumbScale(bigThumb, { virtualWidth: 1600 });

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


