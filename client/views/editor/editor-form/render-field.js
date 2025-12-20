import { normalizeLang } from '../../../lib/i18n.js';

function translateLabelRightEl({ h, onTranslateField, slideId, key }) {
  if (!onTranslateField) return null;
  return h(
    'div',
    { class: 'row', style: 'gap:8px; align-items:center;' },
    [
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
            await onTranslateField?.({ slideId, key });
          } catch {
            // ignore; editor handles toast
          }
        },
      }),
    ]
  );
}

function affectsLabelForSlide({ slideType, fieldKey }) {
  return (
    (slideType === 'title-slide' && fieldKey === 'title') ||
    (slideType === 'chapter-title-slide' && fieldKey === 'title') ||
    (slideType === 'content-slide' && fieldKey === 'title') ||
    (slideType === 'lijstje-slide' && fieldKey === 'title') ||
    (slideType === 'chart-slide' && fieldKey === 'title') ||
    (slideType === 'image-text-slide' && fieldKey === 'title') ||
    (slideType === 'quote-slide' && fieldKey === 'quote') ||
    (slideType === 'image-slide' &&
      (fieldKey === 'caption' || fieldKey === 'title'))
  );
}

export function createRenderField({
  h,
  pres,
  slide,
  def,
  PARTNER_LOGOS,
  fieldRenderers,
  markDirty,
  rerenderEditor,
  scheduleUiRefresh,
  updateSelectedSlideListItem,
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
    fieldImages,
  } = fieldRenderers || {};

  return function renderField(field) {
    if (!field) return null;

    // i18n UX: only show the alt-text field for the active language.
    // (Avoid confusing users by showing both NL and EN fields at once.)
    const activeLang = normalizeLang(pres?.i18n?.active) || 'nl';
    if (field.key === 'altNl' && activeLang !== 'nl') return null;
    if (field.key === 'altEn' && activeLang === 'nl') return null;

    if (field.type === 'string') {
      const affectsLabel = affectsLabelForSlide({
        slideType: slide.type,
        fieldKey: field.key,
      });
      const labelRightEl = translateLabelRightEl({
        h,
        onTranslateField,
        slideId: slide.id,
        key: field.key,
      });
      return fieldText(
        field.label,
        slide.content[field.key] || '',
        (v) => {
          slide.content[field.key] = v;
          markDirty?.();
          if (affectsLabel) updateSelectedSlideListItem?.();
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
      const labelRightEl = translateLabelRightEl({
        h,
        onTranslateField,
        slideId: slide.id,
        key: field.key,
      });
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
      const val = slide.content[field.key] ?? def.defaults[field.key];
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
        rerenderEditor?.();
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

    if (field.type === 'items') {
      const arr = Array.isArray(slide.content?.[field.key])
        ? slide.content[field.key]
        : structuredClone(def?.defaults?.[field.key] || []);
      const minItems = Math.max(0, Number(field?.minItems || 0) || 0);
      const maxItems = Math.max(minItems, Number(field?.maxItems || 99) || 99);
      const itemDefaults =
        field?.itemDefaults && typeof field.itemDefaults === 'object'
          ? field.itemDefaults
          : {};
      const itemFields = Array.isArray(field?.itemFields) ? field.itemFields : [];

      const wrap = h('div', { class: 'stack' });
      wrap.append(
        h('div', { class: 'field-label', text: field.label || field.key })
      );

      const setArr = (next) => {
        slide.content[field.key] = next;
        markDirty?.();
        rerenderEditor?.(); // easier than diffing DOM for add/remove
        scheduleUiRefresh?.();
      };

      const makeInput = (label, value, { maxLength } = {}, onChange) => {
        const input = h('input', {
          class: 'form-input',
          value: value ?? '',
        });
        if (Number(maxLength) > 0) input.maxLength = Number(maxLength);
        input.addEventListener('input', () => onChange(input.value));
        return h('div', { class: 'stack' }, [
          h('div', { class: 'field-label', text: label }),
          input,
        ]);
      };

      const list = h('div', { class: 'stack', style: 'gap:12px' });
      for (let i = 0; i < arr.length; i += 1) {
        const item = arr[i] && typeof arr[i] === 'object' ? arr[i] : {};
        const group = h('div', { class: 'stack card-group' });
        const header = h('div', {
          class: 'row spread card-group-header',
          style: 'align-items:center',
        });
        header.append(
          h('div', { class: 'card-group-title', text: `Item ${i + 1}` })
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
                  next[i] && typeof next[i] === 'object' ? { ...next[i] } : {};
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
          slide.type === 'lijstje-slide' && field.key === 'items' ? 1 : 2;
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
            setArr([...arr, structuredClone(itemDefaults)]);
          },
        })
      );

      return wrap;
    }

    return null;
  };
}


