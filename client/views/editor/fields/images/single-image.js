/**
 * Single image field renderer
 */
import { t } from '../../../../lib/ui-i18n.js';
import { createAltSetter, applyAltFromLibraryItem, applyAltFromImageKitPick } from './alt-utils.js';

/**
 * Create a single image field renderer
 * @param {Object} ctx - Context with dependencies
 * @returns {Function} Field renderer function
 */
export function createFieldImage(ctx) {
  const {
    h,
    BACKGROUNDS,
    openImageLibraryPicker,
    openImageKitPicker,
    features,
    pres,
    normalizeLang,
    otherLang,
    markDirty,
    scheduleUiRefresh,
    rerenderEditor,
  } = ctx;

  const flags = features && typeof features === 'object' ? features : {};
  const uploadsDisabled = !!flags.disableUploads;
  const disableImageLibrary = !!flags.disableImageLibrary;
  const imagekitOnly = !!flags.imagekitOnly;

  const normalizeUrl = (x) => {
    if (typeof x === 'string') return x.trim();
    if (x && typeof x === 'object' && typeof x.url === 'string') return x.url.trim();
    return '';
  };

  const normalizeUrlList = (arr) =>
    (Array.isArray(arr) ? arr : []).map(normalizeUrl).filter(Boolean);

  return function fieldImage(slide, field, onUploadedUrl) {
    const wrap = h('div', { class: 'stack is-field' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || t('editor.image.fieldLabel', 'Image'),
      })
    );

    const preview = h('div', { class: 'help' });
    const current = slide.content?.[field.key];
    const img = current
      ? h('img', { src: current, class: 'editor-img-preview' })
      : null;
    if (img) preview.append(img);
    wrap.append(preview);

    const row = h('div', { class: 'row is-wrap' });
    if (current) {
      row.append(
        h('button', {
          class: 'btn btn-danger',
          text: t('common.delete', 'Delete'),
          onclick: () => onUploadedUrl(''),
        })
      );
    }

    // Library picker button
    if (!disableImageLibrary && typeof openImageLibraryPicker === 'function' && !imagekitOnly) {
      row.append(
        h('button', {
          class: 'btn btn-secondary',
          text: t('editor.image.chooseOrUpload', 'Choose / upload…'),
          onclick: () => {
            const activeLang = normalizeLang?.(pres?.i18n?.active) || 'nl';
            const other = typeof otherLang === 'function' ? otherLang(activeLang) : null;
            const setAltForLang = createAltSetter({
              slide,
              pres,
              normalizeLang,
              activeLang,
              fieldKey: 'alt',
            });

            openImageLibraryPicker?.({
              title: t('editor.image.libraryTitle', 'Images'),
              allowCaptionCredit: 'caption' in (slide?.content || {}),
              context: {
                presentationTitle: typeof pres?.title === 'string' ? pres.title : '',
                slideId: slide?.id || '',
                slideType: slide?.type || '',
                slideTitle:
                  slide?.content && typeof slide.content === 'object' && typeof slide.content.title === 'string'
                    ? slide.content.title
                    : '',
              },
              onPick: (it, { applyCaptionCredit } = {}) => {
                onUploadedUrl(it?.url || '');
                slide.content = slide.content && typeof slide.content === 'object' ? slide.content : {};

                applyAltFromLibraryItem({ item: it, activeLang, otherLang: other, setAltForLang });

                if (
                  applyCaptionCredit &&
                  typeof slide.content.caption === 'string' &&
                  !slide.content.caption.trim() &&
                  typeof it?.photographer === 'string' &&
                  it.photographer.trim()
                ) {
                  slide.content.caption = `${t('editor.image.photoCreditPrefix', 'Photo:')} ${it.photographer.trim()}`;
                }

                markDirty?.();
                rerenderEditor?.();
                scheduleUiRefresh?.();
              },
            });
          },
        })
      );
    }

    // ImageKit picker button
    if (typeof openImageKitPicker === 'function') {
      row.append(
        h('button', {
          class: 'btn btn-secondary',
          text: t('editor.image.chooseImageKit', 'ImageKit…'),
          onclick: () => {
            const activeLang = normalizeLang?.(pres?.i18n?.active) || 'nl';
            const other = typeof otherLang === 'function' ? otherLang(activeLang) : null;
            const setAltForLang = createAltSetter({
              slide,
              pres,
              normalizeLang,
              activeLang,
              fieldKey: 'alt',
            });

            openImageKitPicker?.({
              title: t('editor.image.imageKitTitle', 'ImageKit'),
              docId: pres?.id || '',
              context: {
                presentationTitle: typeof pres?.title === 'string' ? pres.title : '',
                slideId: slide?.id || '',
                slideType: slide?.type || '',
                slideTitle:
                  slide?.content && typeof slide.content === 'object' && typeof slide.content.title === 'string'
                    ? slide.content.title
                    : '',
              },
              onPick: (picked) => {
                const url = typeof picked?.url === 'string' ? picked.url.trim() : '';
                if (!url) return;
                onUploadedUrl(url);

                slide.content = slide.content && typeof slide.content === 'object' ? slide.content : {};
                if (picked?.fileId) slide.content.imagekitFileId = picked.fileId;

                applyAltFromImageKitPick({ picked, activeLang, otherLang: other, setAltForLang });

                markDirty?.();
                rerenderEditor?.();
                scheduleUiRefresh?.();
              },
            });
          },
        })
      );
    }
    wrap.append(row);

    // Preset images
    const presetUrls = field?.presetSource === 'backgrounds' ? normalizeUrlList(BACKGROUNDS) : [];
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', { class: 'help', text: t('editor.image.presets', 'Preset images') })
      );
      const grid = h('div', { class: 'row is-wrap is-start' });
      for (const url of presetUrls) {
        grid.append(
          h('button', { class: 'btn btn-secondary editor-img-thumb-btn', onclick: () => onUploadedUrl(url) }, [
            h('img', { src: url, class: 'editor-img-thumb' }),
          ])
        );
      }
      presetsWrap.append(grid);
      wrap.append(presetsWrap);
    }

    wrap.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? t('editor.image.help.uploadsDisabled', 'Choose from the library (recommended). Uploads are disabled.')
          : t('editor.image.help.withUploads', 'Choose from the library (recommended) or upload a new image.'),
      }),
      uploadsDisabled
        ? null
        : h('div', {
            class: 'help',
            text: t(
              'editor.image.help.storage',
              'Local uploads are stored in /server/uploads. ImageKit assets stay hosted on ImageKit and are used via URL.'
            ),
          })
    );

    return wrap;
  };
}
