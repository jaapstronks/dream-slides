import { TITLE_BG_PRESETS } from '../editor-utils.js';
import { t } from '../../../lib/ui-i18n.js';

export function createImageFields({
  h,
  api,
  BACKGROUNDS,
  openImageLibraryPicker,
  readFileAsDataUrl,
  features,
  pres,
  normalizeLang,
  otherLang,
  markDirty,
  scheduleUiRefresh,
  rerenderEditor,
} = {}) {
  const flags = features && typeof features === 'object' ? features : {};
  const uploadsDisabled = !!flags.disableUploads;
  const normalizeUrl = (x) => {
    if (typeof x === 'string') return x.trim();
    if (x && typeof x === 'object' && typeof x.url === 'string')
      return x.url.trim();
    return '';
  };
  const normalizeUrlList = (arr) =>
    (Array.isArray(arr) ? arr : [])
      .map(normalizeUrl)
      .filter(Boolean);

  const fieldImage = (slide, field, onUploadedUrl) => {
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
      ? h('img', {
          src: current,
          class: 'editor-img-preview',
        })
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

    row.append(
      h('button', {
        class: 'btn btn-secondary',
        text: t(
          'editor.image.chooseOrUpload',
          'Choose / upload…'
        ),
        onclick: () => {
          const activeLang =
            normalizeLang?.(pres?.i18n?.active) || 'nl';
          const other =
            typeof otherLang === 'function' ? otherLang(activeLang) : null;

          const setAltForLang = (lang, alt) => {
            const l = normalizeLang?.(lang);
            if (!l) return;
            // If this language is the active editor buffer, update the slide object directly.
            if (l === activeLang) {
              slide.content = slide.content && typeof slide.content === 'object' ? slide.content : {};
              slide.content.alt = typeof alt === 'string' ? alt : '';
              return;
            }
            // Otherwise, only update if the other language version exists locally.
            const ver = pres?.i18n?.versions?.[l];
            const slides = Array.isArray(ver?.slides) ? ver.slides : null;
            if (!slides) return;
            const tgt = slides.find((s) => s?.id === slide?.id);
            if (!tgt) return;
            tgt.content = tgt.content && typeof tgt.content === 'object' ? tgt.content : {};
            tgt.content.alt = typeof alt === 'string' ? alt : '';
          };

          openImageLibraryPicker?.({
            title: t(
              'editor.image.libraryTitle',
              'Images'
            ),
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

              slide.content =
                slide.content && typeof slide.content === 'object'
                  ? slide.content
                  : {};

              const alts =
                it?.alts && typeof it.alts === 'object' ? it.alts : {};
              // Write alt into BOTH language buffers (if the other version exists),
              // while keeping alt as a single per-language translatable field.
              setAltForLang(activeLang, alts?.[activeLang] || '');
              if (other) setAltForLang(other, alts?.[other] || '');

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
      }),
    );
    wrap.append(row);

    const presetUrls =
      field?.presetSource === 'backgrounds'
        ? normalizeUrlList(BACKGROUNDS)
        : [];
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', {
          class: 'help',
          text: t('editor.image.presets', 'Preset images'),
        })
      );
      const grid = h('div', {
        class: 'row is-wrap is-start',
      });
      for (const url of presetUrls) {
        grid.append(
          h(
            'button',
            {
              class: 'btn btn-secondary editor-img-thumb-btn',
              onclick: () => onUploadedUrl(url),
            },
            [
              h('img', {
                src: url,
                class: 'editor-img-thumb',
              }),
            ]
          )
        );
      }
      presetsWrap.append(grid);
      wrap.append(presetsWrap);
    }

    wrap.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? t(
              'editor.image.help.uploadsDisabled',
              'Choose from the library (recommended). Uploads are disabled.'
            )
          : t(
              'editor.image.help.withUploads',
              'Choose from the library (recommended) or upload a new image.'
            ),
      }),
      uploadsDisabled
        ? null
        : h('div', {
            class: 'help',
            text: t(
              'editor.image.help.storage',
              'Images are stored locally in /server/uploads and used via URL.'
            ),
          })
    );

    return wrap;
  };

  // Title slide wants a different order.
  const fieldTitleBgImage = (slide, field, onUploadedUrl) => {
    const wrap = h('div', { class: 'stack is-field' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || 'Background image',
      })
    );

    const current = slide.content?.[field.key];

    const controls = h('div', {
      class: 'row is-wrap',
    });
    if (current) {
      controls.append(
        h('button', {
          class: 'btn btn-danger',
          text: t('common.delete', 'Delete'),
          onclick: () => onUploadedUrl(''),
        })
      );
    }
    controls.append(
      h('button', {
        class: 'btn btn-secondary',
        text: t('editor.image.chooseOrUpload', 'Choose / upload…'),
        onclick: () => {
          const activeLang =
            normalizeLang?.(pres?.i18n?.active) || 'nl';
          const other =
            typeof otherLang === 'function' ? otherLang(activeLang) : null;
          const setBgAltForLang = (lang, alt) => {
            const l = normalizeLang?.(lang);
            if (!l) return;
            if (l === activeLang) {
              slide.content =
                slide.content && typeof slide.content === 'object'
                  ? slide.content
                  : {};
              slide.content.bgAlt = typeof alt === 'string' ? alt : '';
              return;
            }
            const ver = pres?.i18n?.versions?.[l];
            const slides = Array.isArray(ver?.slides) ? ver.slides : null;
            if (!slides) return;
            const tgt = slides.find((s) => s?.id === slide?.id);
            if (!tgt) return;
            tgt.content =
              tgt.content && typeof tgt.content === 'object'
                ? tgt.content
                : {};
            tgt.content.bgAlt = typeof alt === 'string' ? alt : '';
          };

          openImageLibraryPicker?.({
            title: t(
              'editor.image.bgLibraryTitle',
              'Background images'
            ),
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
              const alts =
                it?.alts && typeof it.alts === 'object' ? it.alts : {};
              setBgAltForLang(activeLang, alts?.[activeLang] || '');
              if (other) setBgAltForLang(other, alts?.[other] || '');
              markDirty?.();
              rerenderEditor?.();
              scheduleUiRefresh?.();
            },
          });
        },
      })
    );
    wrap.append(controls);
    wrap.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? t(
              'editor.image.bgHelp.uploadsDisabled',
              'Choose an existing image from the library. Uploads are disabled.'
            )
          : t(
              'editor.image.bgHelp.withUploads',
              'Choose an existing image from the library, or upload a new one.'
            ),
      })
    );

    // Small preview (the big live slide preview is in the right column)
    if (current) {
      wrap.append(
        h('img', {
          src: current,
          alt: '',
          class: 'editor-img-preview',
        })
      );
    }

    // Preset images
    const presetUrls = TITLE_BG_PRESETS;
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack card-group' });
      presetsWrap.append(
        h('div', {
          class: 'card-group-title',
          text: t('editor.image.defaultBackgrounds', 'Default backgrounds'),
        })
      );
      const grid = h('div', {
        class: 'row is-wrap is-start',
      });
      for (const url of presetUrls) {
        grid.append(
          h(
            'button',
            {
              class: 'btn btn-secondary editor-img-thumb-btn',
              onclick: () => onUploadedUrl(url),
            },
            [
              h('img', {
                src: url,
                class: 'editor-img-thumb',
              }),
            ]
          )
        );
      }
      presetsWrap.append(grid);
      wrap.append(presetsWrap);
    }

    return wrap;
  };

  const fieldImages = (slide, field, presetUrls, onChange) => {
    const wrap = h('div', { class: 'stack is-field' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || t('editor.images.fieldLabel', 'Images'),
      })
    );

    const maxItems = Number(field?.maxItems || 0) || null;
    const current = Array.isArray(slide.content?.[field.key])
      ? slide.content[field.key]
      : [];
    const set = new Set(current);
    const normalizedPresets = normalizeUrlList(presetUrls);
    const presetSet = new Set(normalizedPresets);

    // Presets
    const presets = h('div', { class: 'stack is-field' });
    presets.append(
      h('div', {
        class: 'help',
        text: t('editor.images.presets.logos', 'Preset logos'),
      })
    );
    for (const url of normalizedPresets) {
      const row = h('label', {
        class: 'row',
      });
      const cb = h('input', { type: 'checkbox' });
      cb.checked = set.has(url);
      cb.addEventListener('change', () => {
        const next = new Set(
          Array.isArray(slide.content?.[field.key])
            ? slide.content[field.key]
            : []
        );
        if (cb.checked) next.add(url);
        else next.delete(url);
        let arr = Array.from(next);
        if (maxItems) arr = arr.slice(0, maxItems);
        onChange(arr);
      });
      const thumb = h('img', {
        src: url,
        class: 'editor-logo-thumb-sm',
      });
      const name = url.split('/').pop() || url;
      row.append(cb, thumb, h('div', { class: 'help', text: name }));
      presets.append(row);
    }
    wrap.append(presets);

    // Current selection preview + remove
    const selected = h('div', { class: 'stack is-field' });
    selected.append(
      h('div', {
        class: 'help',
        text: t('editor.images.selectedLogos', 'Selected logos'),
      })
    );
    if (!current.length) {
      selected.append(
        h('div', {
          class: 'help',
          text: t('editor.images.noneSelected', 'None selected'),
        })
      );
    } else {
      for (const url of current) {
        const isPreset = presetSet.has(url);
        const row = h('div', {
          class: 'row',
        });
        row.append(
          h('img', {
            src: url,
            class: 'editor-logo-thumb-md',
          }),
          h('div', { class: 'help', text: url })
        );
        if (isPreset) {
          row.append(
            h('div', {
              class: 'help',
              text: t(
                'editor.images.presetHint',
                'Preset (uncheck above to remove)'
              ),
            })
          );
        } else {
          row.append(
            h('button', {
              class: 'btn btn-danger',
              text: t('common.delete', 'Delete'),
              onclick: () => onChange(current.filter((u) => u !== url)),
            })
          );
        }
        selected.append(row);
      }
    }
    wrap.append(selected);

    // Add from shared library (works even when uploads are disabled)
    if (typeof openImageLibraryPicker === 'function') {
      const addFromLib = h('div', { class: 'stack is-field' });
      addFromLib.append(
        h('div', {
          class: 'help',
          text: t(
            'editor.images.addFromLibrary.help',
            'Add from the shared library'
          ),
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: t(
            'editor.images.addFromLibrary',
            'Add from library…'
          ),
          onclick: () => {
            const activeLang =
              normalizeLang?.(pres?.i18n?.active) || 'nl';
            const other =
              typeof otherLang === 'function' ? otherLang(activeLang) : null;
            const setAltForLogoIndex = (lang, idx, alt) => {
              const l = normalizeLang?.(lang);
              if (!l) return;
              const key = `logo${idx + 1}Alt`;
              // Only set if that key exists on the slide content (opt-in).
              if (
                !slide?.content ||
                typeof slide.content !== 'object' ||
                !(key in slide.content)
              )
                return;
              if (l === activeLang) {
                slide.content[key] = typeof alt === 'string' ? alt : '';
                return;
              }
              const ver = pres?.i18n?.versions?.[l];
              const slides = Array.isArray(ver?.slides) ? ver.slides : null;
              if (!slides) return;
              const tgt = slides.find((s) => s?.id === slide?.id);
              if (!tgt) return;
              tgt.content =
                tgt.content && typeof tgt.content === 'object'
                  ? tgt.content
                  : {};
              tgt.content[key] = typeof alt === 'string' ? alt : '';
            };

            openImageLibraryPicker?.({
              title: t('editor.images.libraryTitle', 'Images'),
              allowCaptionCredit: false,
              onPick: (it) => {
                const url = typeof it?.url === 'string' ? it.url.trim() : '';
                if (!url) return;
                const next = Array.isArray(slide.content?.[field.key])
                  ? slide.content[field.key].slice()
                  : [];
                const wasPresent = next.includes(url);
                next.push(url);
                const deduped = Array.from(
                  new Set(next.filter((u) => typeof u === 'string' && u.trim()))
                );
                onChange(maxItems ? deduped.slice(0, maxItems) : deduped);

                // If this slide has per-logo alt fields (like split-partner-title-slide),
                // auto-fill the alt for the newly added logo index.
                if (!wasPresent) {
                  const idx = deduped.indexOf(url);
                  const alts =
                    it?.alts && typeof it.alts === 'object' ? it.alts : {};
                  setAltForLogoIndex(activeLang, idx, alts?.[activeLang] || '');
                  if (other) setAltForLogoIndex(other, idx, alts?.[other] || '');
                  markDirty?.();
                  rerenderEditor?.();
                  scheduleUiRefresh?.();
                }
              },
            });
          },
        })
      );
      wrap.append(addFromLib);
    }

    // Upload custom logos
    const up = h('div', { class: 'stack is-field' });
    up.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? t(
              'editor.images.upload.disabled',
              'Uploading custom logos is disabled.'
            )
          : t(
              'editor.images.upload.help',
              'Upload custom logos (they will be added to the selection)'
            ),
      })
    );
    if (!uploadsDisabled) {
      const input = h('input', {
        type: 'file',
        class: 'form-input',
        accept: 'image/*,.svg',
        multiple: true,
      });
      input.addEventListener('change', async () => {
        const files = Array.from(input.files || []);
        if (!files.length) return;
        const next = Array.isArray(slide.content?.[field.key])
          ? slide.content[field.key].slice()
          : [];
        for (const file of files) {
          const dataUrl = await readFileAsDataUrl(file);
          const saved = await api('/api/uploads', {
            method: 'POST',
            body: JSON.stringify({
              dataUrl,
              originalName: file.name,
            }),
          });
          next.push(saved.url);
        }
        const deduped = Array.from(
          new Set(next.filter((u) => typeof u === 'string' && u.trim()))
        );
        onChange(maxItems ? deduped.slice(0, maxItems) : deduped);
        input.value = '';
      });
      up.append(input);
    }
    if (maxItems)
      up.append(
        h('div', { class: 'help', text: `Max ${maxItems} logos.` })
      );
    wrap.append(up);

    return wrap;
  };

  return { fieldImage, fieldTitleBgImage, fieldImages };
}


