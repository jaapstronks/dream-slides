/**
 * Title slide background image field renderer
 */
import { TITLE_BG_PRESETS } from '../../editor-utils.js';
import { t } from '../../../../lib/ui-i18n.js';
import { createAltSetter, applyAltFromLibraryItem, applyAltFromImageKitPick } from './alt-utils.js';

/**
 * Create a title background image field renderer
 * @param {Object} ctx - Context with dependencies
 * @returns {Function} Field renderer function
 */
export function createFieldTitleBgImage(ctx) {
  const {
    h,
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

  return function fieldTitleBgImage(slide, field, onUploadedUrl) {
    const wrap = h('div', { class: 'stack is-field' });
    wrap.append(
      h('div', { class: 'field-label', text: field?.label || 'Background image' })
    );

    const current = slide.content?.[field.key];
    const controls = h('div', { class: 'row is-wrap' });

    if (current) {
      controls.append(
        h('button', {
          class: 'btn btn-danger',
          text: t('common.delete', 'Delete'),
          onclick: () => onUploadedUrl(''),
        })
      );
    }

    // Library picker button
    controls.append(
      h('button', {
        class: 'btn btn-secondary',
        text: t('editor.image.chooseOrUpload', 'Choose / upload…'),
        onclick: () => {
          const activeLang = normalizeLang?.(pres?.i18n?.active) || 'nl';
          const other = typeof otherLang === 'function' ? otherLang(activeLang) : null;
          const setBgAltForLang = createAltSetter({
            slide,
            pres,
            normalizeLang,
            activeLang,
            fieldKey: 'bgAlt',
          });

          openImageLibraryPicker?.({
            title: t('editor.image.bgLibraryTitle', 'Background images'),
            allowCaptionCredit: false,
            context: {
              presentationTitle: typeof pres?.title === 'string' ? pres.title : '',
              slideId: slide?.id || '',
              slideType: slide?.type || '',
              slideTitle:
                slide?.content && typeof slide.content === 'object' && typeof slide.content.title === 'string'
                  ? slide.content.title
                  : '',
            },
            onPick: (it) => {
              onUploadedUrl(it?.url || '');
              applyAltFromLibraryItem({ item: it, activeLang, otherLang: other, setAltForLang: setBgAltForLang });
              markDirty?.();
              rerenderEditor?.();
              scheduleUiRefresh?.();
            },
          });
        },
      })
    );

    // ImageKit picker button
    if (typeof openImageKitPicker === 'function') {
      controls.append(
        h('button', {
          class: 'btn btn-secondary',
          text: t('editor.image.chooseBgImageKit', 'ImageKit…'),
          onclick: () => {
            const activeLang = normalizeLang?.(pres?.i18n?.active) || 'nl';
            const other = typeof otherLang === 'function' ? otherLang(activeLang) : null;
            const setBgAltForLang = createAltSetter({
              slide,
              pres,
              normalizeLang,
              activeLang,
              fieldKey: 'bgAlt',
            });

            openImageKitPicker?.({
              title: t('editor.image.imageKitBgTitle', 'ImageKit'),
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
                if (picked?.fileId) slide.content.bgImagekitFileId = picked.fileId;

                applyAltFromImageKitPick({ picked, activeLang, otherLang: other, setAltForLang: setBgAltForLang });

                markDirty?.();
                rerenderEditor?.();
                scheduleUiRefresh?.();
              },
            });
          },
        })
      );
    }

    wrap.append(controls);
    wrap.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? t('editor.image.bgHelp.uploadsDisabled', 'Choose an existing image from the library. Uploads are disabled.')
          : t('editor.image.bgHelp.withUploads', 'Choose an existing image from the library, or upload a new one.'),
      })
    );

    // Small preview
    if (current) {
      wrap.append(h('img', { src: current, alt: '', class: 'editor-img-preview' }));
    }

    // Preset backgrounds
    const presetUrls = TITLE_BG_PRESETS;
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack card-group' });
      presetsWrap.append(
        h('div', { class: 'card-group-title', text: t('editor.image.defaultBackgrounds', 'Default backgrounds') })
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

    return wrap;
  };
}
