import { TITLE_BG_PRESETS } from '../editor-utils.js';

export function createImageFields({
  h,
  api,
  BACKGROUNDS,
  openImageLibraryPicker,
  readFileAsDataUrl,
  features,
  markDirty,
  scheduleUiRefresh,
  rerenderEditor,
} = {}) {
  const flags = features && typeof features === 'object' ? features : {};
  const uploadsDisabled = !!flags.disableUploads;
  const fieldImage = (slide, field, onUploadedUrl) => {
    const wrap = h('div', { class: 'stack is-field' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || 'Afbeelding',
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
          text: 'Verwijderen',
          onclick: () => onUploadedUrl(''),
        })
      );
    }

    row.append(
      h('button', {
        class: 'btn btn-secondary',
        text: 'Kies uit beeldbank…',
        onclick: () => {
          openImageLibraryPicker?.({
            title: 'Beeldbank: kies een afbeelding',
            allowCaptionCredit: 'caption' in (slide?.content || {}),
            onPick: (it, { applyCaptionCredit } = {}) => {
              onUploadedUrl(it?.url || '');

              if (slide?.content && typeof slide.content === 'object') {
                slide.content.altNl = it?.altNl || '';
                slide.content.altEn = it?.altEn || '';
                slide.content.photographer = it?.photographer || '';
                slide.content.imageTitle = it?.title || '';

                if (
                  applyCaptionCredit &&
                  typeof slide.content.caption === 'string' &&
                  !slide.content.caption.trim() &&
                  typeof it?.photographer === 'string' &&
                  it.photographer.trim()
                ) {
                  slide.content.caption = `Foto: ${it.photographer.trim()}`;
                }
              }

              markDirty?.();
              rerenderEditor?.();
              scheduleUiRefresh?.();
            },
          });
        },
      }),
      uploadsDisabled
        ? null
        : (() => {
            const uploadInput = h('input', {
              type: 'file',
              accept: 'image/*,.svg',
              hidden: true,
            });
            uploadInput.addEventListener('change', async () => {
              const file = uploadInput.files?.[0];
              if (!file) return;
              const dataUrl = await readFileAsDataUrl(file);
              const saved = await api('/api/uploads', {
                method: 'POST',
                body: JSON.stringify({
                  dataUrl,
                  originalName: file.name,
                }),
              });
              uploadInput.value = '';
              onUploadedUrl(saved.url);
            });

            const btn = h('button', {
              class: 'btn btn-secondary',
              text: 'Upload eigen afbeelding…',
              onclick: () => uploadInput.click(),
            });
            return h('div', {}, [btn, uploadInput]);
          })()
    );
    wrap.append(row);

    const presetUrls = field?.presetSource === 'backgrounds' ? BACKGROUNDS : [];
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', { class: 'help', text: 'Vooraf ingestelde afbeeldingen' })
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
          ? 'Kies uit de beeldbank (aanbevolen). Uploads zijn uitgeschakeld.'
          : 'Kies uit de beeldbank (aanbevolen) of upload een eigen afbeelding (custom).',
      }),
      uploadsDisabled
        ? null
        : h('div', {
            class: 'help',
            text: 'Afbeeldingen worden lokaal opgeslagen in /server/uploads en via URL gebruikt.',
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
          text: 'Verwijderen',
          onclick: () => onUploadedUrl(''),
        })
      );
    }
    controls.append(
      h('button', {
        class: 'btn btn-secondary',
        text: 'Kies',
        onclick: () => {
          openImageLibraryPicker?.({
            title: 'Beeldbank: kies achtergrondafbeelding',
            allowCaptionCredit: false,
            onPick: (it) => onUploadedUrl(it?.url || ''),
          });
        },
      }),
      uploadsDisabled
        ? null
        : (() => {
            const uploadInput = h('input', {
              type: 'file',
              accept: 'image/*,.svg',
              hidden: true,
            });
            uploadInput.addEventListener('change', async () => {
              const file = uploadInput.files?.[0];
              if (!file) return;
              const dataUrl = await readFileAsDataUrl(file);
              const saved = await api('/api/uploads', {
                method: 'POST',
                body: JSON.stringify({
                  dataUrl,
                  originalName: file.name,
                }),
              });
              uploadInput.value = '';
              onUploadedUrl(saved.url);
            });
            controls.append(uploadInput);
            return h('button', {
              class: 'btn btn-secondary',
              text: 'Upload',
              onclick: () => uploadInput.click(),
            });
          })()
    );
    wrap.append(controls);
    wrap.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? 'Kies een bestaande afbeelding uit de beeldbank. Uploads zijn uitgeschakeld.'
          : 'Kies een bestaande afbeelding uit de beeldbank, of upload een eigen afbeelding voor alleen deze slide.',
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
        h('div', { class: 'card-group-title', text: 'Standaard achtergronden' })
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
      h('div', { class: 'field-label', text: field?.label || 'Images' })
    );

    const maxItems = Number(field?.maxItems || 0) || null;
    const current = Array.isArray(slide.content?.[field.key])
      ? slide.content[field.key]
      : [];
    const set = new Set(current);
    const presetSet = new Set(Array.isArray(presetUrls) ? presetUrls : []);

    // Presets
    const presets = h('div', { class: 'stack is-field' });
    presets.append(h('div', { class: 'help', text: 'Vooraf ingestelde logo’s' }));
    for (const url of Array.isArray(presetUrls) ? presetUrls : []) {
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
      h('div', { class: 'help', text: "Geselecteerde logo's" })
    );
    if (!current.length) {
      selected.append(h('div', { class: 'help', text: 'Geen geselecteerd' }));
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
              text: 'Vooraf ingesteld (vink hierboven uit om te verwijderen)',
            })
          );
        } else {
          row.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              onclick: () => onChange(current.filter((u) => u !== url)),
            })
          );
        }
        selected.append(row);
      }
    }
    wrap.append(selected);

    // Upload custom logos
    const up = h('div', { class: 'stack is-field' });
    up.append(
      h('div', {
        class: 'help',
        text: uploadsDisabled
          ? "Aangepaste logo's uploaden is uitgeschakeld."
          : "Aangepaste logo's uploaden (worden toegevoegd aan de selectie)",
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


