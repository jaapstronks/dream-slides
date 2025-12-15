import { TITLE_BG_PRESETS } from '../editor-utils.js';

export function createImageFields({
  h,
  api,
  BACKGROUNDS,
  openImageLibraryPicker,
  readFileAsDataUrl,
  markDirty,
  scheduleUiRefresh,
  rerenderEditor,
} = {}) {
  const fieldImage = (slide, field, onUploadedUrl) => {
    const wrap = h('div', { class: 'stack' });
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
          style:
            'max-width:100%; border-radius:10px; border:1px solid rgba(255,255,255,0.12)',
        })
      : null;
    if (img) preview.append(img);
    wrap.append(preview);

    const row = h('div', { class: 'row', style: 'flex-wrap:wrap' });
    if (current) {
      row.append(
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          onclick: () => onUploadedUrl(''),
        })
      );
    }

    const uploadInput = h('input', {
      type: 'file',
      accept: 'image/*,.svg',
      style: 'display:none',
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
      h('button', {
        class: 'btn btn-secondary',
        text: 'Upload eigen afbeelding…',
        onclick: () => uploadInput.click(),
      }),
      uploadInput
    );
    wrap.append(row);

    const presetUrls = field?.presetSource === 'backgrounds' ? BACKGROUNDS : [];
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', { class: 'help', text: 'Vooraf ingestelde afbeeldingen' })
      );
      const grid = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:flex-start; gap:10px',
      });
      for (const url of presetUrls) {
        grid.append(
          h(
            'button',
            {
              class: 'btn btn-secondary',
              style:
                'padding:0; border-radius:10px; overflow:hidden; width:140px; height:78px; border:1px solid rgba(255,255,255,0.16)',
              onclick: () => onUploadedUrl(url),
            },
            [
              h('img', {
                src: url,
                style:
                  'display:block; width:100%; height:100%; object-fit:cover;',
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
        text: 'Kies uit de beeldbank (aanbevolen) of upload een eigen afbeelding (custom).',
      }),
      h('div', {
        class: 'help',
        text: 'Afbeeldingen worden lokaal opgeslagen in /server/uploads en via URL gebruikt.',
      })
    );

    return wrap;
  };

  // Title slide wants a different order.
  const fieldTitleBgImage = (slide, field, onUploadedUrl) => {
    const wrap = h('div', { class: 'stack' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || 'Background image',
      })
    );

    const current = slide.content?.[field.key];

    const controls = h('div', {
      class: 'row',
      style: 'flex-wrap:wrap; align-items:center',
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
    const uploadInput = h('input', {
      type: 'file',
      accept: 'image/*,.svg',
      style: 'display:none',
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

    controls.append(
      h('button', {
        class: 'btn btn-secondary',
        text: 'Kies uit beeldbank…',
        onclick: () => {
          openImageLibraryPicker?.({
            title: 'Beeldbank: kies achtergrondafbeelding',
            allowCaptionCredit: false,
            onPick: (it) => onUploadedUrl(it?.url || ''),
          });
        },
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Upload eigen afbeelding…',
        onclick: () => uploadInput.click(),
      })
    );
    wrap.append(controls, uploadInput);
    wrap.append(
      h('div', {
        class: 'help',
        text: 'Kies een bestaande afbeelding uit de beeldbank, of upload een eigen afbeelding voor alleen deze slide.',
      })
    );

    // Preset images
    const presetUrls = TITLE_BG_PRESETS;
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', { class: 'field-label', text: 'Standaard achtergronden' })
      );
      const grid = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:flex-start; gap:10px',
      });
      for (const url of presetUrls) {
        grid.append(
          h(
            'button',
            {
              class: 'btn btn-secondary',
              style:
                'padding:0; border-radius:10px; overflow:hidden; width:140px; height:78px; border:1px solid rgba(255,255,255,0.16)',
              onclick: () => onUploadedUrl(url),
            },
            [
              h('img', {
                src: url,
                style:
                  'display:block; width:100%; height:100%; object-fit:cover;',
              }),
            ]
          )
        );
      }
      presetsWrap.append(grid);
      wrap.append(presetsWrap);
    }

    // Large preview at bottom
    if (current) {
      const preview = h('div', { class: 'stack' });
      preview.append(h('div', { class: 'field-label', text: 'Voorbeeld' }));
      preview.append(
        h(
          'div',
          {
            style:
              'border-radius:12px; overflow:hidden; border:1px solid rgba(255,255,255,0.14); background: rgba(0,0,0,0.18); aspect-ratio: 16 / 9;',
          },
          [
            h('img', {
              src: current,
              style:
                'display:block; width:100%; height:100%; object-fit:cover;',
            }),
          ]
        )
      );
      wrap.append(preview);
    }

    return wrap;
  };

  const fieldImages = (slide, field, presetUrls, onChange) => {
    const wrap = h('div', { class: 'stack' });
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
    const presets = h('div', { class: 'stack' });
    presets.append(h('div', { class: 'help', text: 'Vooraf ingestelde logo’s' }));
    for (const url of Array.isArray(presetUrls) ? presetUrls : []) {
      const row = h('label', {
        class: 'row',
        style: 'gap:10px; align-items:center',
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
        style:
          'width:72px; height:40px; object-fit:contain; background:#fff; border-radius:8px; border:1px solid rgba(255,255,255,0.12)',
      });
      const name = url.split('/').pop() || url;
      row.append(cb, thumb, h('div', { class: 'help', text: name }));
      presets.append(row);
    }
    wrap.append(presets);

    // Current selection preview + remove
    const selected = h('div', { class: 'stack' });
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
          style: 'gap:10px; align-items:center',
        });
        row.append(
          h('img', {
            src: url,
            style:
              'width:96px; height:54px; object-fit:contain; background:#fff; border-radius:10px; border:1px solid rgba(255,255,255,0.12)',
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
    const up = h('div', { class: 'stack' });
    up.append(
      h('div', {
        class: 'help',
        text: "Aangepaste logo's uploaden (worden toegevoegd aan de selectie)",
      })
    );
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
    if (maxItems)
      up.append(
        h('div', { class: 'help', text: `Max ${maxItems} logos.` })
      );
    wrap.append(up);

    return wrap;
  };

  return { fieldImage, fieldTitleBgImage, fieldImages };
}


