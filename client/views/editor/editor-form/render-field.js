import { debugLog } from '../../../lib/debug.js';
import { t } from '../../../lib/ui-i18n.js';

function translateLabelRightEl({ h, onTranslateField, slideId, key }) {
  if (!onTranslateField) return null;
  return h('button', {
    class: 'btn btn-secondary is-compact-sm is-pill',
    type: 'button',
    text: t('editor.translateField', 'Translate'),
    title: t(
      'editor.translateField.title',
      'Fill this field from the other language (with preview).'
    ),
    onclick: async () => {
      try {
        await onTranslateField?.({ slideId, key });
      } catch (e) {
        debugLog('[editor] translate field failed', { slideId, key, e });
        // ignore; editor handles toast
      }
    },
  });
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
    fieldNumber,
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

    if (field.type === 'string') {
      const affectsLabel = affectsLabelForSlide({
        slideType: slide.type,
        fieldKey: field.key,
      });
      const isAltField =
        field.key === 'alt' ||
        field.key === 'bgAlt' ||
        String(field.key || '').toLowerCase().endsWith('alt');
      const helpText =
        typeof field.helpText === 'string' && field.helpText.trim()
          ? t(field.helpTextKey || field.key + '.help', field.helpText)
          : isAltField
            ? t(
                'editor.alt.help',
                "Describe what's important in the image (not the slide title). Aim for ~120–180 characters."
              )
            : '';
      const helpCopyExample =
        typeof field.helpCopyExample === 'string' && field.helpCopyExample.trim()
          ? field.helpCopyExample
          : '';
      const labelRightEl = translateLabelRightEl({
        h,
        onTranslateField,
        slideId: slide.id,
        key: field.key,
      });
      return fieldText(
        t(field.labelKey || field.key, field.label || field.key),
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
          helpText,
          helpCopyExample,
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
        t(field.labelKey || field.key, field.label || field.key),
        slide.content[field.key] || '',
        isTable
          ? t(
              'editor.markdown.tableHelp',
              'Use a markdown pipe table: header row, separator row (---), then body rows. Example: | Col | Val |'
            )
          : t(
              'editor.markdown.help',
              'Supports paragraphs, lists, bold/italic, links, and markdown tables.'
            ),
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

    if (field.type === 'number') {
      if (!fieldNumber) return null;
      const val = slide.content[field.key];
      const helpText =
        typeof field.helpText === 'string' && field.helpText.trim()
          ? t(field.helpTextKey || field.key + '.help', field.helpText)
          : '';
      return fieldNumber(
        t(field.labelKey || field.key, field.label || field.key),
        val ?? '',
        (v) => {
          slide.content[field.key] = v;
          markDirty?.();
          scheduleUiRefresh?.();
        },
        {
          required: !!field.required,
          min: field.min,
          max: field.max,
          step: field.step,
          helpText,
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

      const wrap = h('div', { class: 'stack is-field' });
      wrap.append(
        h('div', {
          class: 'field-label',
          text: t(field.labelKey || field.key, field.label || field.key),
        })
      );

      const getCurrentArr = () =>
        Array.isArray(slide.content?.[field.key])
          ? slide.content[field.key]
          : arr;

      const setArr = (next) => {
        slide.content[field.key] = next;
        markDirty?.();
        scheduleUiRefresh?.();
      };

      const makeInput = (label, value, { maxLength } = {}, onChange) => {
        const input = h('input', {
          class: 'form-input',
          value: value ?? '',
        });
        if (Number(maxLength) > 0) input.maxLength = Number(maxLength);
        input.addEventListener('input', () => onChange(input.value));
        return h('div', { class: 'stack is-field' }, [
          h('div', { class: 'field-label', text: label }),
          input,
        ]);
      };

      const list = h('div', { class: 'stack is-gap-lg' });
      const cols =
        slide.type === 'lijstje-slide' && field.key === 'items' ? 1 : 2;
      const isKpiMetrics =
        slide.type === 'kpi-metrics-slide' && field.key === 'metrics';

      const btnAdd = h('button', {
        class: 'btn btn-secondary',
        text: t('editor.items.add', '+ Add item'),
      });

      const renderList = () => {
        const current = getCurrentArr();
        list.innerHTML = '';

        for (let i = 0; i < current.length; i += 1) {
          const item =
            current[i] && typeof current[i] === 'object' ? current[i] : {};
          const group = h('div', { class: 'stack card-group' });
          const header = h('div', {
            class: 'row spread card-group-header',
          });
          header.append(
            h('div', {
              class: 'card-group-title',
              text: t('editor.items.itemN', 'Item {n}', { n: i + 1 }),
            })
          );
          header.append(
            h('button', {
              class: 'btn btn-danger',
              text: t('common.delete', 'Delete'),
              disabled: current.length <= minItems,
              onclick: () => {
                const now = getCurrentArr();
                if (now.length <= minItems) return;
                const next = now.slice();
                next.splice(i, 1);
                setArr(next);
                renderList();
              },
            })
          );
          group.append(header);

          const setItemKey = (key, v) => {
            const now = getCurrentArr();
            const next = now.slice();
            const nextItem =
              next[i] && typeof next[i] === 'object' ? { ...next[i] } : {};
            nextItem[key] = v;
            next[i] = nextItem;
            slide.content[field.key] = next;
            markDirty?.();
            scheduleUiRefresh?.();
          };

          const fieldByItemKey = new Map(
            itemFields
              .filter((f) => f && f.type === 'string')
              .map((f) => [String(f.key || ''), f])
          );

          const makeByKey = (key) => {
            const f = fieldByItemKey.get(key);
            if (!f) return null;
            return makeInput(
              t(f.labelKey || key, f.label || key),
              item?.[key] || '',
              { maxLength: f.maxLength },
              (v) => setItemKey(key, v)
            );
          };

          if (isKpiMetrics) {
            // KPI metrics UX: label on its own line; delta + note side-by-side.
            const row1 = fieldGrid([makeByKey('value'), makeByKey('unit')], 2);
            const row2 = fieldGrid([makeByKey('label')], 1);
            const row3 = fieldGrid([makeByKey('delta'), makeByKey('note')], 2);
            if (row1) group.append(row1);
            if (row2) group.append(row2);
            if (row3) group.append(row3);
          } else {
            const rowFields = [];
            for (const f of itemFields) {
              if (!f || f.type !== 'string') continue;
              const key = String(f.key || '');
              rowFields.push(makeByKey(key));
            }
            group.append(fieldGrid(rowFields, cols));
          }
          list.append(group);
        }

        btnAdd.disabled = current.length >= maxItems;
      };

      btnAdd.addEventListener('click', () => {
        const current = getCurrentArr();
        if (current.length >= maxItems) return;
        setArr([...current, structuredClone(itemDefaults)]);
        renderList();
      });

      wrap.append(list, btnAdd);
      renderList();

      return wrap;
    }

    return null;
  };
}


