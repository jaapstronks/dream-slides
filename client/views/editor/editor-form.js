import { normalizeLang } from '../../lib/i18n.js';

export function createRerenderEditor({
  h,
  editorMount,
  pres,
  SLIDE_TYPES,
  getSelectedSlideId,
  setSelectedSlideId,
  markDirty,
  rerenderSlideList,
  rerenderPreview,
  scheduleUiRefresh,
  updateSelectedSlideListItem,
  PARTNER_LOGOS,
  fieldRenderers,
  onTranslateSlide,
  onTranslateField,
} = {}) {
  const {
    fieldText,
    fieldTextarea,
    fieldEnum,
    fieldGrid,
    fieldBackground,
    fieldIconPicker,
    fieldImage,
    fieldTitleBgImage,
    fieldImages,
  } = fieldRenderers || {};

  const removeCardAtIndex = (slide, idx1) => {
    const clampCount = () =>
      Math.max(
        1,
        Math.min(
          4,
          Number(slide?.content?.cardCount || 4) || 4
        )
      );
    const count = clampCount();
    const idx = Math.max(
      1,
      Math.min(count, Number(idx1) || 1)
    );
    if (count <= 1) return false;

    // Shift cards up from idx..count-1
    for (let i = idx; i < count; i += 1) {
      const nextLabel =
        slide.content?.[`card${i + 1}Label`] || '';
      const nextBody =
        slide.content?.[`card${i + 1}Body`] || '';
      slide.content[`card${i}Label`] = nextLabel;
      slide.content[`card${i}Body`] = nextBody;
    }
    // Clear last
    slide.content[`card${count}Label`] = '';
    slide.content[`card${count}Body`] = '';
    slide.content.cardCount = String(count - 1);
    return true;
  };

  const removeIconGridCardAtIndex = (slide, idx1) => {
    const clampCount = () =>
      Math.max(
        1,
        Math.min(
          6,
          Number(slide?.content?.cardCount || 6) || 6
        )
      );
    const count = clampCount();
    const idx = Math.max(
      1,
      Math.min(count, Number(idx1) || 1)
    );
    if (count <= 1) return false;

    for (let i = idx; i < count; i += 1) {
      slide.content[`card${i}Icon`] =
        slide.content?.[`card${i + 1}Icon`] || '';
      slide.content[`card${i}Title`] =
        slide.content?.[`card${i + 1}Title`] || '';
      slide.content[`card${i}Body`] =
        slide.content?.[`card${i + 1}Body`] || '';
    }
    slide.content[`card${count}Icon`] = '';
    slide.content[`card${count}Title`] = '';
    slide.content[`card${count}Body`] = '';
    slide.content.cardCount = String(count - 1);
    return true;
  };

  return function rerenderEditor() {
    editorMount.innerHTML = '';
    const slide = pres.slides.find(
      (s) => s.id === getSelectedSlideId?.()
    );
    if (!slide) return;
    const isFollowInviteSlide =
      slide.type === 'follow-invite-slide';

    const header = h('div', { class: 'row spread' });
    const headerActions = h('div', { class: 'row' });
    header.append(
      h('div', {
        class: 'pill',
        text: SLIDE_TYPES[slide.type]?.label || slide.type,
      }),
      headerActions
    );
    if (!isFollowInviteSlide) {
      headerActions.append(
        h('button', {
          class: 'btn btn-secondary',
          text: 'Vul slide…',
          title:
            'Vul deze slide met een vertaling vanuit de andere taal (met preview)',
          onclick: async () => {
            try {
              await onTranslateSlide?.({ slideId: slide.id });
            } catch {
              // ignore; editor handles toast
            }
          },
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: 'Dupliceren',
          onclick: () => {
            const clone = structuredClone(slide);
            clone.id = globalThis.crypto?.randomUUID
              ? globalThis.crypto.randomUUID()
              : String(Math.random()).slice(2);
            if (clone.type === 'poll-slide') {
              const nextPollId = globalThis.crypto
                ?.randomUUID
                ? globalThis.crypto.randomUUID()
                : String(Math.random()).slice(2);
              if (
                !clone.content ||
                typeof clone.content !== 'object'
              )
                clone.content = {};
              clone.content.pollId = nextPollId;
            }
            pres.slides.splice(
              pres.slides.findIndex(
                (s) => s.id === slide.id
              ) + 1,
              0,
              clone
            );
            setSelectedSlideId?.(clone.id);
            markDirty?.();
            rerenderSlideList?.();
            rerenderEditor();
            rerenderPreview?.();
          },
        }),
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          onclick: () => {
            if (!confirm('Deze slide verwijderen?')) return;
            pres.slides = pres.slides.filter(
              (s) => s.id !== slide.id
            );
            setSelectedSlideId?.(
              pres.slides?.[0]?.id || null
            );
            markDirty?.();
            rerenderSlideList?.();
            rerenderEditor();
            rerenderPreview?.();
          },
        })
      );
    } else {
      headerActions.append(
        h('div', {
          class: 'pill',
          text: 'Automatisch',
          title:
            'Deze slide wordt automatisch beheerd. Je kunt hem wel aan/uit zetten.',
        })
      );
    }
    editorMount.append(header);

    const def = SLIDE_TYPES[slide.type];
    const form = h('div', {
      class: 'stack editor-form',
      style: 'margin-top:12px',
    });

    const fieldByKey = new Map(
      (def?.fields || []).map((f) => [f.key, f])
    );
    const used = new Set();

    const affectsLabelFor = (field) =>
      (slide.type === 'title-slide' &&
        field.key === 'title') ||
      (slide.type === 'chapter-title-slide' &&
        field.key === 'title') ||
      (slide.type === 'content-slide' &&
        field.key === 'title') ||
      (slide.type === 'lijstje-slide' &&
        field.key === 'title') ||
      (slide.type === 'chart-slide' &&
        field.key === 'title') ||
      (slide.type === 'image-text-slide' &&
        field.key === 'title') ||
      (slide.type === 'quote-slide' &&
        field.key === 'quote') ||
      (slide.type === 'image-slide' &&
        (field.key === 'caption' || field.key === 'title'));

    const renderField = (field) => {
      if (!field) return null;
      // i18n UX: only show the alt-text field for the active language.
      // (Avoid confusing users by showing both NL and EN fields at once.)
      const activeLang = normalizeLang(pres?.i18n?.active) || 'nl';
      if (field.key === 'altNl' && activeLang !== 'nl') return null;
      if (field.key === 'altEn' && activeLang === 'nl') return null;
      if (field.type === 'string') {
        const affectsLabel = affectsLabelFor(field);
        const labelRightEl = onTranslateField
          ? h('div', { class: 'row', style: 'gap:8px; align-items:center;' }, [
              h('button', {
                class: 'btn btn-secondary',
                type: 'button',
                text: 'Vertaal',
                title:
                  'Vul dit veld met een vertaling vanuit de andere taal (met preview).',
                style:
                  'padding: 4px 10px; border-radius: 999px; font-size: 12px; line-height: 1.1;',
                onclick: async () => {
                  try {
                    await onTranslateField?.({
                      slideId: slide.id,
                      key: field.key,
                    });
                  } catch {
                    // ignore; editor handles toast
                  }
                },
              }),
            ])
          : null;
        return fieldText(
          field.label,
          slide.content[field.key] || '',
          (v) => {
            slide.content[field.key] = v;
            markDirty?.();
            if (affectsLabel)
              updateSelectedSlideListItem?.();
            scheduleUiRefresh?.();
          },
          {
            maxLength: field.maxLength,
            required: !!field.required,
            labelRightEl,
          }
        );
      }
      if (field.type === 'markdown') {
        const isTable = false;
        const labelRightEl = onTranslateField
          ? h('div', { class: 'row', style: 'gap:8px; align-items:center;' }, [
              h('button', {
                class: 'btn btn-secondary',
                type: 'button',
                text: 'Vertaal',
                title:
                  'Vul dit veld met een vertaling vanuit de andere taal (met preview).',
                style:
                  'padding: 4px 10px; border-radius: 999px; font-size: 12px; line-height: 1.1;',
                onclick: async () => {
                  try {
                    await onTranslateField?.({
                      slideId: slide.id,
                      key: field.key,
                    });
                  } catch {
                    // ignore; editor handles toast
                  }
                },
              }),
            ])
          : null;
        return fieldTextarea(
          field.label,
          slide.content[field.key] || '',
          isTable
            ? 'Use a markdown pipe table: header row, separator row (---), then body rows. Example: | Col | Val |'
            : 'Supports paragraphs, lists, bold/italic, links, and markdown tables.',
          (v) => {
            slide.content[field.key] = v;
            markDirty?.();
            scheduleUiRefresh?.();
          },
          {
            maxLength: field.maxLength,
            required: !!field.required,
            labelRightEl,
          }
        );
      }
      if (field.type === 'enum') {
        const val =
          slide.content[field.key] ??
          def.defaults[field.key];
        const renderer =
          field?.key === 'background' && fieldBackground
            ? fieldBackground
            : fieldEnum;
        return renderer(field, val, (v) => {
          slide.content[field.key] = v;
          markDirty?.();
          scheduleUiRefresh?.();
        });
      }
      if (field.type === 'image') {
        return fieldImage(slide, field, (url) => {
          slide.content[field.key] = url;
          markDirty?.();
          rerenderEditor();
          scheduleUiRefresh?.();
        });
      }
      if (field.type === 'images') {
        return fieldImages(
          slide,
          field,
          field.presetSource === 'partnerlogos'
            ? PARTNER_LOGOS
            : [],
          (arr) => {
            slide.content[field.key] = arr;
            markDirty?.();
            scheduleUiRefresh?.();
          }
        );
      }
      if (field.type === 'items') {
        const arr = Array.isArray(
          slide.content?.[field.key]
        )
          ? slide.content[field.key]
          : structuredClone(
              def?.defaults?.[field.key] || []
            );
        const minItems = Math.max(
          0,
          Number(field?.minItems || 0) || 0
        );
        const maxItems = Math.max(
          minItems,
          Number(field?.maxItems || 99) || 99
        );
        const itemDefaults =
          field?.itemDefaults &&
          typeof field.itemDefaults === 'object'
            ? field.itemDefaults
            : {};
        const itemFields = Array.isArray(field?.itemFields)
          ? field.itemFields
          : [];

        const wrap = h('div', { class: 'stack' });
        wrap.append(
          h('div', {
            class: 'field-label',
            text: field.label || field.key,
          })
        );

        const setArr = (next) => {
          slide.content[field.key] = next;
          markDirty?.();
          rerenderEditor(); // easier than diffing DOM for add/remove
          scheduleUiRefresh?.();
        };

        const makeInput = (
          label,
          value,
          { maxLength } = {},
          onChange
        ) => {
          const input = h('input', {
            class: 'form-input',
            value: value ?? '',
          });
          if (Number(maxLength) > 0)
            input.maxLength = Number(maxLength);
          input.addEventListener('input', () =>
            onChange(input.value)
          );
          return h('div', { class: 'stack' }, [
            h('div', { class: 'field-label', text: label }),
            input,
          ]);
        };

        const list = h('div', {
          class: 'stack',
          style: 'gap:12px',
        });
        for (let i = 0; i < arr.length; i += 1) {
          const item =
            arr[i] && typeof arr[i] === 'object'
              ? arr[i]
              : {};
          const group = h('div', {
            class: 'stack card-group',
          });
          const header = h('div', {
            class: 'row spread card-group-header',
            style: 'align-items:center',
          });
          header.append(
            h('div', {
              class: 'card-group-title',
              text: `Item ${i + 1}`,
            })
          );
          header.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              disabled: arr.length <= minItems,
              onclick: () => {
                if (arr.length <= minItems) return;
                const next = arr.slice();
                next.splice(i, 1);
                setArr(next);
              },
            })
          );
          group.append(header);

          const rowFields = [];
          for (const f of itemFields) {
            if (!f || f.type !== 'string') continue;
            const key = String(f.key || '');
            rowFields.push(
              makeInput(
                f.label || key,
                item?.[key] || '',
                { maxLength: f.maxLength },
                (v) => {
                  const next = arr.slice();
                  const nextItem =
                    next[i] && typeof next[i] === 'object'
                      ? { ...next[i] }
                      : {};
                  nextItem[key] = v;
                  next[i] = nextItem;
                  slide.content[field.key] = next;
                  markDirty?.();
                  scheduleUiRefresh?.();
                }
              )
            );
          }
          const cols =
            slide.type === 'lijstje-slide' &&
            field.key === 'items'
              ? 1
              : 2;
          group.append(fieldGrid(rowFields, cols));
          list.append(group);
        }
        wrap.append(list);

        wrap.append(
          h('button', {
            class: 'btn btn-secondary',
            text: '+ Item toevoegen',
            disabled: arr.length >= maxItems,
            onclick: () => {
              if (arr.length >= maxItems) return;
              setArr([
                ...arr,
                structuredClone(itemDefaults),
              ]);
            },
          })
        );

        return wrap;
      }
      return null;
    };

    const add = (key) => {
      const f = fieldByKey.get(key);
      if (!f) return;
      const el = renderField(f);
      if (el) form.append(el);
      used.add(key);
    };

    // Special-case ordering / custom UIs per slide type.
    if (slide.type === 'follow-invite-slide') {
      if (
        !slide.content ||
        typeof slide.content !== 'object'
      )
        slide.content = {};

      const targetLangRaw = String(
        slide.content?.targetLang || ''
      ).trim();
      const targetLang =
        targetLangRaw === 'en-GB' ? 'en-GB' : 'nl';
      const targetLabel =
        targetLang === 'en-GB' ? 'Engels' : 'Nederlands';

      const expl = h('div', {
        class: 'help',
        style:
          'padding:10px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.16); line-height: 1.45;',
        text: 'Deze “Follow-along invite” slide is automatisch aangemaakt voor tijdens presenteren aan een publiek met een mix van Nederlands/Engels. De QR-code opent live de andere taalversie (follow-along). Deze slide wordt niet meegenomen in publiceren of exports. Je kunt hem wel uitzetten; hij blijft in de lijst staan (grijs) maar wordt overgeslagen tijdens presenteren.',
      });
      form.append(expl);

      const toggleRow = h('label', {
        class: 'row',
        style:
          'gap:10px; align-items:center; padding-top: 4px;',
      });
      const cb = h('input', { type: 'checkbox' });
      cb.checked = slide.content.enabled !== false;
      cb.addEventListener('change', () => {
        slide.content.enabled = !!cb.checked;
        markDirty?.();
        rerenderSlideList?.();
        rerenderPreview?.();
        scheduleUiRefresh?.();
      });
      toggleRow.append(
        cb,
        h('div', {
          class: 'help',
          text: 'Gebruik deze slide tijdens presenteren',
        })
      );
      form.append(toggleRow);

      form.append(
        fieldText(
          `Titel (${targetLabel})`,
          slide.content.customTitle || '',
          (v) => {
            slide.content.customTitle = v;
            markDirty?.();
            scheduleUiRefresh?.();
          }
        )
      );
      form.append(
        fieldTextarea(
          `Tekst (${targetLabel})`,
          slide.content.customBody || '',
          'Leeg laten = standaardtekst.',
          (v) => {
            slide.content.customBody = v;
            markDirty?.();
            scheduleUiRefresh?.();
          }
        )
      );
    } else if (slide.type === 'card-stack-slide') {
      add('title');
      add('subtitle');

      used.add('cardCount');
      for (let i = 1; i <= 4; i += 1) {
        used.add(`card${i}Label`);
        used.add(`card${i}Body`);
      }

      const cardControls = h('div', { class: 'stack' });
      cardControls.append(
        h('div', { class: 'field-label', text: 'Kaarten' })
      );
      const controlsRow = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:center',
      });

      const count = Math.max(
        1,
        Math.min(
          4,
          Number(slide.content?.cardCount || 4) || 4
        )
      );

      const setCount = (n) => {
        const next = Math.max(
          1,
          Math.min(4, Number(n) || 1)
        );
        slide.content.cardCount = String(next);
        markDirty?.();
        rerenderEditor();
        scheduleUiRefresh?.();
      };
      const addCard = () => {
        if (count >= 4) return;
        setCount(count + 1);
      };

      controlsRow.append(
        h('button', {
          class: 'btn btn-secondary',
          text: '+ Kaart toevoegen',
          disabled: count >= 4,
          onclick: () => addCard(),
        }),
        h('div', { class: 'pill', text: `${count} / 4` })
      );
      cardControls.append(controlsRow);
      form.append(cardControls);

      for (let i = 1; i <= count; i += 1) {
        const cardWrap = h('div', {
          class: 'stack card-group',
        });
        const cardHeader = h('div', {
          class: 'row spread card-group-header',
          style: 'align-items:center',
        });
        cardHeader.append(
          h('div', {
            class: 'card-group-title',
            text: `Kaart ${i}`,
          })
        );
        if (count > 1) {
          cardHeader.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              title: `Kaart ${i} verwijderen`,
              onclick: () => {
                const ok = removeCardAtIndex(slide, i);
                if (!ok) return;
                markDirty?.();
                rerenderEditor();
                scheduleUiRefresh?.();
              },
            })
          );
        }
        cardWrap.append(cardHeader);

        const labelKey = `card${i}Label`;
        const bodyKey = `card${i}Body`;

        const labelInput = fieldText(
          'Label',
          slide.content?.[labelKey] || '',
          (v) => {
            slide.content[labelKey] = v;
            markDirty?.();
            scheduleUiRefresh?.();
          }
        );

        const ta = h('textarea', {
          class: 'form-input',
          style: 'min-height:110px; resize:vertical',
        });
        ta.value = slide.content?.[bodyKey] || '';
        ta.addEventListener('input', () => {
          slide.content[bodyKey] = ta.value;
          markDirty?.();
          scheduleUiRefresh?.();
        });
        const bodyInput = h('div', { class: 'stack' }, [
          h('div', {
            class: 'field-label',
            text: 'Inhoud (Markdown)',
          }),
          ta,
        ]);

        cardWrap.append(
          fieldGrid([labelInput, bodyInput], 2)
        );
        form.append(cardWrap);

        used.add(labelKey);
        used.add(bodyKey);
      }
    } else if (slide.type === 'icon-card-grid-slide') {
      add('title');
      add('subtitle');

      used.add('cardCount');
      for (let i = 1; i <= 6; i += 1) {
        used.add(`card${i}Icon`);
        used.add(`card${i}Title`);
        used.add(`card${i}Body`);
      }

      const cardControls = h('div', { class: 'stack' });
      cardControls.append(
        h('div', { class: 'field-label', text: 'Kaarten' })
      );
      const controlsRow = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:center',
      });

      const count = Math.max(
        1,
        Math.min(
          6,
          Number(slide.content?.cardCount || 6) || 6
        )
      );

      const setCount = (n) => {
        const next = Math.max(
          1,
          Math.min(6, Number(n) || 1)
        );
        slide.content.cardCount = String(next);
        markDirty?.();
        rerenderEditor();
        scheduleUiRefresh?.();
      };
      const addCard = () => {
        if (count >= 6) return;
        setCount(count + 1);
      };

      controlsRow.append(
        h('button', {
          class: 'btn btn-secondary',
          text: '+ Kaart toevoegen',
          disabled: count >= 6,
          onclick: () => addCard(),
        }),
        h('div', { class: 'pill', text: `${count} / 6` })
      );
      cardControls.append(controlsRow);
      form.append(cardControls);

      for (let i = 1; i <= count; i += 1) {
        const cardWrap = h('div', {
          class: 'stack card-group',
        });
        const cardHeader = h('div', {
          class: 'row spread card-group-header',
          style: 'align-items:center',
        });
        cardHeader.append(
          h('div', {
            class: 'card-group-title',
            text: `Kaart ${i}`,
          })
        );
        if (count > 1) {
          cardHeader.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              title: `Kaart ${i} verwijderen`,
              onclick: () => {
                const ok = removeIconGridCardAtIndex(
                  slide,
                  i
                );
                if (!ok) return;
                markDirty?.();
                rerenderEditor();
                scheduleUiRefresh?.();
              },
            })
          );
        }
        cardWrap.append(cardHeader);

        const iconKey = `card${i}Icon`;
        const titleKey = `card${i}Title`;
        const bodyKey = `card${i}Body`;

        const iconInput = fieldIconPicker(
          'Pictogram',
          slide.content?.[iconKey] || '',
          (v) => {
            slide.content[iconKey] = v;
            markDirty?.();
            scheduleUiRefresh?.();
          },
          {
            helpText:
              'Zoek (EN), bv. lightbulb / gear / users.',
          }
        );

        const titleInput = fieldText(
          'Titel',
          slide.content?.[titleKey] || '',
          (v) => {
            slide.content[titleKey] = v;
            markDirty?.();
            scheduleUiRefresh?.();
          }
        );

        const ta = h('textarea', {
          class: 'form-input',
          style: 'min-height:110px; resize:vertical',
        });
        ta.value = slide.content?.[bodyKey] || '';
        ta.addEventListener('input', () => {
          slide.content[bodyKey] = ta.value;
          markDirty?.();
          scheduleUiRefresh?.();
        });
        const bodyInput = h('div', { class: 'stack' }, [
          h('div', { class: 'field-label', text: 'Tekst' }),
          ta,
        ]);

        cardWrap.append(
          fieldGrid([iconInput, titleInput], 2)
        );
        cardWrap.append(bodyInput);
        form.append(cardWrap);

        used.add(iconKey);
        used.add(titleKey);
        used.add(bodyKey);
      }
    } else if (slide.type === 'title-slide') {
      add('title');
      add('subtitle');
      // Background is a compact control; keep it half-width.
      const bgField = fieldByKey.get('background');
      if (bgField) {
        used.add('background');
        const bgEl = renderField(bgField);
        if (bgEl) {
          bgEl.style.maxWidth = '50%';
          form.append(bgEl);
        }
      }

      // Custom ordered UI for title background image.
      const bgImageField = fieldByKey.get('bgImage');
      if (bgImageField) {
        used.add('bgImage');
        form.append(
          fieldTitleBgImage(slide, bgImageField, (url) => {
            slide.content[bgImageField.key] = url;
            markDirty?.();
            rerenderEditor();
            scheduleUiRefresh?.();
          })
        );
      }
    } else if (slide.type === 'content-slide') {
      // Content slides benefit from keeping layout/background compact side-by-side.
      add('title');

      const layoutField = fieldByKey.get('layout');
      const bgField = fieldByKey.get('background');
      if (layoutField || bgField) {
        used.add('layout');
        used.add('background');
        const layoutEl = layoutField
          ? renderField(layoutField)
          : null;
        const bgEl = bgField ? renderField(bgField) : null;
        const row = fieldGrid([layoutEl, bgEl], 2);
        if (row) form.append(row);
      }

      add('body');
    } else if (slide.type === 'lijstje-slide') {
      add('title');
      add('subtitle');

      const variantField = fieldByKey.get('variant');
      const bgField = fieldByKey.get('background');
      if (variantField || bgField) {
        used.add('variant');
        used.add('background');
        const vEl = variantField
          ? renderField(variantField)
          : null;
        const bgEl = bgField ? renderField(bgField) : null;
        const row = fieldGrid([vEl, bgEl], 2);
        if (row) form.append(row);
      }

      add('items');
    } else if (slide.type === 'chart-slide') {
      add('title');
      add('subtitle');
      add('chartType');

      // Custom data editor: textarea + import button + chart-type specific help.
      used.add('data');
      const dataWrap = h('div', { class: 'stack' });
      dataWrap.append(
        h('div', {
          class: 'field-label',
          text: 'Data (CSV/TSV)',
        })
      );

      const btnRow = h('div', {
        class: 'row',
        style:
          'gap:10px; flex-wrap:wrap; align-items:center',
      });
      const fileInput = h('input', {
        type: 'file',
        accept: '.csv,text/csv',
        style: 'display:none',
      });
      const btnImport = h('button', {
        class: 'btn btn-secondary',
        text: 'Importeer CSV',
        onclick: () => fileInput.click(),
      });
      const btnExample = h('button', {
        class: 'btn btn-secondary',
        text: 'Voorbeeld',
        onclick: () => {
          const ct = String(
            slide.content?.chartType || 'bar'
          );
          slide.content.data =
            ct === 'line'
              ? 'X,Serie 1,Serie 2\nJan,12,8\nFeb,18,11\nMar,15,9'
              : ct === 'pie'
              ? 'Label,Value\nA,10\nB,25\nC,15'
              : 'Label,Value\nA,10\nB,25\nC,15';
          markDirty?.();
          rerenderEditor();
          scheduleUiRefresh?.();
        },
      });
      btnRow.append(btnImport, btnExample, fileInput);
      dataWrap.append(btnRow);

      const ta = h('textarea', {
        class: 'form-input',
        style: 'min-height:220px; resize:vertical',
      });
      ta.value = slide.content?.data || '';
      ta.addEventListener('input', () => {
        slide.content.data = ta.value;
        markDirty?.();
        scheduleUiRefresh?.();
      });

      fileInput.addEventListener('change', async () => {
        const f = fileInput.files?.[0];
        if (!f) return;
        try {
          const text = await f.text();
          slide.content.data = text;
          markDirty?.();
          rerenderEditor();
          scheduleUiRefresh?.();
        } catch {
          // ignore
        } finally {
          // allow re-selecting same file
          fileInput.value = '';
        }
      });

      const ct = String(slide.content?.chartType || 'bar');
      const help =
        ct === 'line'
          ? 'Plak TSV (uit Sheets/Excel) of CSV.\nLine formaat: X, Serie 1, optioneel Serie 2.\nGebruik de header (eerste rij) om serie-namen te zetten, of vul “Serie 1 naam (legend)” / “Serie 2 naam (legend)” in.\nVoorbeeld:\nX,Revenue,Cost\nJan,12,8\nFeb,18,11'
          : 'Plak TSV (uit Sheets/Excel) of CSV.\nBar/Pie formaat: Label, Value.\nVoorbeeld:\nLabel,Value\nA,10\nB,25\nC,15';
      dataWrap.append(
        ta,
        h('div', { class: 'help', text: help })
      );
      form.append(dataWrap);

      const bgField = fieldByKey.get('background');
      const showValuesField = fieldByKey.get('showValues');
      const showLegendField = fieldByKey.get('showLegend');
      const pieLabelModeField =
        fieldByKey.get('pieLabelMode');
      if (bgField || showValuesField || showLegendField) {
        used.add('background');
        used.add('showValues');
        used.add('showLegend');
        used.add('pieLabelMode');
        const bgEl = bgField ? renderField(bgField) : null;
        const svEl =
          showValuesField && ct === 'bar'
            ? renderField(showValuesField)
            : null;
        const slEl = showLegendField
          ? renderField(showLegendField)
          : null;
        const plEl =
          pieLabelModeField && ct === 'pie'
            ? renderField(pieLabelModeField)
            : null;
        const row = fieldGrid(
          [
            bgEl,
            ct === 'pie' ? plEl : svEl,
            ct === 'line' || ct === 'pie' ? slEl : null,
          ].filter(Boolean),
          3
        );
        if (row) form.append(row);
      }

      // Only show line-specific fields when needed.
      if (ct === 'line') {
        add('xLabel');
        add('yLabel');
        add('series1Label');
        add('series2Label');
      } else if (ct === 'bar') {
        add('xLabel');
        add('yLabel');
      }
    } else {
      for (const f of def.fields || []) add(f.key);
    }

    for (const f of def.fields || []) {
      if (!used.has(f.key)) add(f.key);
    }

    editorMount.append(form);
  };
}
