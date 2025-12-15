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
} = {}) {
  const {
    fieldText,
    fieldTextarea,
    fieldEnum,
    fieldGrid,
    fieldIconPicker,
    fieldImage,
    fieldTitleBgImage,
    fieldImages,
  } = fieldRenderers || {};

  const removeCardAtIndex = (slide, idx1) => {
    const clampCount = () =>
      Math.max(1, Math.min(4, Number(slide?.content?.cardCount || 4) || 4));
    const count = clampCount();
    const idx = Math.max(1, Math.min(count, Number(idx1) || 1));
    if (count <= 1) return false;

    // Shift cards up from idx..count-1
    for (let i = idx; i < count; i += 1) {
      const nextLabel = slide.content?.[`card${i + 1}Label`] || '';
      const nextBody = slide.content?.[`card${i + 1}Body`] || '';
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
      Math.max(1, Math.min(6, Number(slide?.content?.cardCount || 6) || 6));
    const count = clampCount();
    const idx = Math.max(1, Math.min(count, Number(idx1) || 1));
    if (count <= 1) return false;

    for (let i = idx; i < count; i += 1) {
      slide.content[`card${i}Icon`] = slide.content?.[`card${i + 1}Icon`] || '';
      slide.content[`card${i}Title`] = slide.content?.[`card${i + 1}Title`] || '';
      slide.content[`card${i}Body`] = slide.content?.[`card${i + 1}Body`] || '';
    }
    slide.content[`card${count}Icon`] = '';
    slide.content[`card${count}Title`] = '';
    slide.content[`card${count}Body`] = '';
    slide.content.cardCount = String(count - 1);
    return true;
  };

  return function rerenderEditor() {
    editorMount.innerHTML = '';
    const slide = pres.slides.find((s) => s.id === getSelectedSlideId?.());
    if (!slide) return;

    const header = h('div', { class: 'row spread' });
    header.append(
      h('div', {
        class: 'pill',
        text: SLIDE_TYPES[slide.type]?.label || slide.type,
      }),
      h('div', { class: 'row' }, [
        h('button', {
          class: 'btn btn-secondary',
          text: 'Dupliceren',
          onclick: () => {
            const clone = structuredClone(slide);
            clone.id = globalThis.crypto?.randomUUID
              ? globalThis.crypto.randomUUID()
              : String(Math.random()).slice(2);
            pres.slides.splice(
              pres.slides.findIndex((s) => s.id === slide.id) + 1,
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
            pres.slides = pres.slides.filter((s) => s.id !== slide.id);
            setSelectedSlideId?.(pres.slides?.[0]?.id || null);
            markDirty?.();
            rerenderSlideList?.();
            rerenderEditor();
            rerenderPreview?.();
          },
        }),
      ])
    );
    editorMount.append(header);

    const def = SLIDE_TYPES[slide.type];
    const form = h('div', {
      class: 'stack editor-form',
      style: 'margin-top:12px',
    });

    const fieldByKey = new Map((def?.fields || []).map((f) => [f.key, f]));
    const used = new Set();

    const affectsLabelFor = (field) =>
      (slide.type === 'title-slide' && field.key === 'title') ||
      (slide.type === 'chapter-title-slide' && field.key === 'title') ||
      (slide.type === 'content-slide' && field.key === 'title') ||
      (slide.type === 'image-text-slide' && field.key === 'title') ||
      (slide.type === 'quote-slide' && field.key === 'quote') ||
      (slide.type === 'image-slide' &&
        (field.key === 'caption' || field.key === 'title'));

    const renderField = (field) => {
      if (!field) return null;
      if (field.type === 'string') {
        const affectsLabel = affectsLabelFor(field);
        return fieldText(field.label, slide.content[field.key] || '', (v) => {
          slide.content[field.key] = v;
          markDirty?.();
          if (affectsLabel) updateSelectedSlideListItem?.();
          scheduleUiRefresh?.();
        });
      }
      if (field.type === 'markdown') {
        const isTable = false;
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
          }
        );
      }
      if (field.type === 'enum') {
        const val = slide.content[field.key] ?? def.defaults[field.key];
        return fieldEnum(field, val, (v) => {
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
          field.presetSource === 'partnerlogos' ? PARTNER_LOGOS : [],
          (arr) => {
            slide.content[field.key] = arr;
            markDirty?.();
            scheduleUiRefresh?.();
          }
        );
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
    if (slide.type === 'card-stack-slide') {
      add('title');
      add('subtitle');

      used.add('cardCount');
      for (let i = 1; i <= 4; i += 1) {
        used.add(`card${i}Label`);
        used.add(`card${i}Body`);
      }

      const cardControls = h('div', { class: 'stack' });
      cardControls.append(h('div', { class: 'field-label', text: 'Kaarten' }));
      const controlsRow = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:center',
      });

      const count = Math.max(
        1,
        Math.min(4, Number(slide.content?.cardCount || 4) || 4)
      );

      const setCount = (n) => {
        const next = Math.max(1, Math.min(4, Number(n) || 1));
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
        const cardWrap = h('div', { class: 'stack' });
        const cardHeader = h('div', {
          class: 'row spread',
          style: 'align-items:center',
        });
        cardHeader.append(h('div', { class: 'field-label', text: `Kaart ${i}` }));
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

        const labelInput = fieldText('Label', slide.content?.[labelKey] || '', (v) => {
          slide.content[labelKey] = v;
          markDirty?.();
          scheduleUiRefresh?.();
        });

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
          h('div', { class: 'field-label', text: 'Inhoud (Markdown)' }),
          ta,
        ]);

        cardWrap.append(fieldGrid([labelInput, bodyInput], 2));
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
      cardControls.append(h('div', { class: 'field-label', text: 'Kaarten' }));
      const controlsRow = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:center',
      });

      const count = Math.max(
        1,
        Math.min(6, Number(slide.content?.cardCount || 6) || 6)
      );

      const setCount = (n) => {
        const next = Math.max(1, Math.min(6, Number(n) || 1));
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
        const cardWrap = h('div', { class: 'stack' });
        const cardHeader = h('div', {
          class: 'row spread',
          style: 'align-items:center',
        });
        cardHeader.append(h('div', { class: 'field-label', text: `Kaart ${i}` }));
        if (count > 1) {
          cardHeader.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              title: `Kaart ${i} verwijderen`,
              onclick: () => {
                const ok = removeIconGridCardAtIndex(slide, i);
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

        const iconInput = fieldIconPicker('Pictogram', slide.content?.[iconKey] || '', (v) => {
          slide.content[iconKey] = v;
          markDirty?.();
          scheduleUiRefresh?.();
        }, {
          helpText: 'Zoek op naam (Engels), bijv. “lightbulb”, “gear”, “users”.',
        });

        const titleInput = fieldText('Titel', slide.content?.[titleKey] || '', (v) => {
          slide.content[titleKey] = v;
          markDirty?.();
          scheduleUiRefresh?.();
        });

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

        cardWrap.append(fieldGrid([iconInput, titleInput], 2));
        cardWrap.append(bodyInput);
        form.append(cardWrap);

        used.add(iconKey);
        used.add(titleKey);
        used.add(bodyKey);
      }
    } else if (slide.type === 'title-slide') {
      add('title');
      add('subtitle');
      add('background');

      // Custom ordered UI for title background image.
      const bgField = fieldByKey.get('bgImage');
      if (bgField) {
        used.add('bgImage');
        form.append(
          fieldTitleBgImage(slide, bgField, (url) => {
            slide.content[bgField.key] = url;
            markDirty?.();
            rerenderEditor();
            scheduleUiRefresh?.();
          })
        );
      }
    } else {
      for (const f of def.fields || []) add(f.key);
    }

    for (const f of def.fields || []) {
      if (!used.has(f.key)) add(f.key);
    }

    // Speaker notes (per-slide)
    const notesWrap = h('div', { class: 'stack' });
    notesWrap.append(
      h('div', { class: 'field-label', text: 'Presentator-notities' })
    );
    const notesTa = h('textarea', {
      class: 'form-input',
      style: 'min-height:180px; resize:vertical',
      placeholder:
        "Tekst die je hier schrijft wordt weergegeven op je mobiel. Klik op 'Notes (QR)' (en zorg dat popups niet geblokkeerd worden) om een link te krijgen voor je mobiel",
    });
    notesTa.value = slide.notes || '';
    notesTa.addEventListener('input', () => {
      slide.notes = notesTa.value;
      markDirty?.();
    });
    notesWrap.append(h('div', { class: 'help', text: 'Wordt opgeslagen per slide.' }), notesTa);
    form.append(notesWrap);

    editorMount.append(form);
  };
}


