import { createRenderField } from './editor-form/render-field.js';
import { renderSlideFormByType } from './editor-form/slide-form-router.js';
import { newId } from '../../lib/id.js';
import { debugLog } from '../../lib/debug.js';
import { t } from '../../lib/ui-i18n.js';
import { slidePrimaryLabel } from './editor-utils.js';
import { toast as defaultToast } from '../../lib/toast.js';
import {
  convertSlideToType,
  getConvertibleSlideTypes,
  getConversionLossyKeys,
} from '../../../shared/slide-types.js';

// AI conversion targets for content-slide
const AI_CONVERT_TARGETS = {
  'content-slide': [
    { type: 'lijstje-slide', labelKey: 'slideType.lijstje-slide.label', label: 'List' },
    { type: 'card-stack-slide', labelKey: 'slideType.card-stack-slide.label', label: '4 cards' },
    { type: 'icon-card-grid-slide', labelKey: 'slideType.icon-card-grid-slide.label', label: 'Icon cards' },
  ],
};

/**
 * Build the header actions dropdown menu
 */
function buildHeaderActions({
  h,
  slide,
  pres,
  api,
  toast,
  SLIDE_TYPES,
  openSlideLibraryModal,
  setSelectedSlideId,
  markDirty,
  rerenderSlideList,
  rerenderEditor,
  rerenderPreview,
  updateSelectedSlideListItem,
  onTranslateSlide,
}) {
  const headerActions = h('div', { class: 'row editor-form-header-actions' });
  const isFollowInviteSlide = slide.type === 'follow-invite-slide';
  const canSaveToLibrary = !!api && !isFollowInviteSlide;

  if (isFollowInviteSlide) {
    headerActions.append(
      h('div', {
        class: 'pill',
        text: t('editor.slide.automatic', 'Automatic'),
        title: t(
          'editor.slide.automatic.title',
          'This slide is managed automatically. You can still toggle it on/off.'
        ),
      })
    );
    return headerActions;
  }

  const saveToLibrary = async () => {
    if (!api) return;
    const suggested = slidePrimaryLabel(slide, SLIDE_TYPES);
    const nameRaw = prompt(
      t('editor.slideLibrary.save.prompt', 'Name this slide for your library:'),
      suggested || ''
    );
    const name = typeof nameRaw === 'string' ? nameRaw.trim() : '';
    if (!name) return;
    try {
      await api('/api/slide-library/personal', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slideType: slide.type,
          content: slide.content || {},
          themeId: pres?.theme || '',
        }),
      });
      toast.success(t('editor.slideLibrary.save.done', 'Saved to personal slide library.'));
      openSlideLibraryModal?.({ initialScope: 'personal', initialQuery: name, allowInsert: true });
    } catch (e) {
      toast.error(String(e?.message || e));
    }
  };

  const actionsDetails = h('details', { class: 'dropdown' });
  const actionsSummary = h(
    'summary',
    {
      class: 'btn btn-secondary btn-icon dropdown-trigger',
      title: t('common.moreOptions', 'More options'),
      'aria-label': t('common.moreOptions', 'More options'),
    },
    [h('span', { text: '⋯', 'aria-hidden': 'true' })]
  );
  const actionsMenu = h('div', { class: 'dropdown-menu dropdown-menu-right' });

  // Build conversion submenu
  const convertible = getConvertibleSlideTypes(slide, { slideTypes: SLIDE_TYPES });
  const defFor = (type) => SLIDE_TYPES?.[type] || null;
  const typeLabel = (type) => {
    const def = defFor(type);
    return t(def?.labelKey || `slideType.${type}.label`, def?.label || type);
  };

  let convertDetails = null;
  if (convertible.length) {
    convertDetails = h('details', { class: 'dropdown dropdown-submenu' });
    const convertSummary = h(
      'summary',
      {
        class: 'dropdown-item dropdown-trigger',
        title: t('editor.slide.convert.title', 'Convert this slide to a different type (best-effort).'),
      },
      [
        h('span', { text: t('editor.slide.convert', 'Convert…') }),
        h('span', { class: 'dropdown-submenu-caret', text: '›', 'aria-hidden': 'true' }),
      ]
    );
    const convertMenu = h('div', { class: 'dropdown-menu dropdown-submenu-menu' });

    for (const toType of convertible) {
      convertMenu.append(
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: typeLabel(toType),
          onclick: () => {
            actionsDetails.open = false;
            convertDetails.open = false;

            const lossy = getConversionLossyKeys(slide, toType, { slideTypes: SLIDE_TYPES });
            if (lossy.length) {
              const ok = confirm(
                t('editor.slide.convert.confirmLossy', 'Convert "{from}" → "{to}"?\n\nThis will remove some fields:\n{fields}\n\n(Notes are kept.)', {
                  from: typeLabel(slide.type),
                  to: typeLabel(toType),
                  fields: lossy.map((k) => `- ${k}`).join('\n'),
                })
              );
              if (!ok) return;
            }

            try {
              const lang = pres?.i18n?.active === 'en-GB' ? 'en-GB' : 'nl';
              const next = convertSlideToType(slide, toType, { slideTypes: SLIDE_TYPES, lang });
              slide.type = next.type;
              slide.content = next.content;
              markDirty?.();
              updateSelectedSlideListItem?.();
              rerenderEditor();
              rerenderPreview?.();
            } catch (e) {
              debugLog('[editor] convert slide failed', e);
              alert(String(e?.message || e));
            }
          },
        })
      );
    }
    convertDetails.append(convertSummary, convertMenu);
  }

  // Build AI conversion submenu
  const aiConvertTargets = AI_CONVERT_TARGETS[slide.type] || [];
  let aiConvertDetails = null;
  if (aiConvertTargets.length && api) {
    aiConvertDetails = h('details', { class: 'dropdown dropdown-submenu' });
    const aiConvertSummary = h(
      'summary',
      {
        class: 'dropdown-item dropdown-trigger',
        title: t('editor.slide.aiConvert.title', 'Use AI to intelligently convert this slide to a different type.'),
      },
      [
        h('span', { text: t('editor.slide.aiConvert', 'AI Convert…') }),
        h('span', { class: 'dropdown-submenu-caret', text: '›', 'aria-hidden': 'true' }),
      ]
    );
    const aiConvertMenu = h('div', { class: 'dropdown-menu dropdown-submenu-menu' });

    for (const target of aiConvertTargets) {
      const targetLabel = t(target.labelKey, target.label);
      aiConvertMenu.append(
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: targetLabel,
          onclick: async () => {
            actionsDetails.open = false;
            aiConvertDetails.open = false;

            toast.info(t('editor.slide.aiConvert.converting', 'Converting with AI…'));

            try {
              const lang = pres?.i18n?.active === 'en-GB' ? 'en-GB' : 'nl';
              const { readPreferredLlmVendor } = await import('../../lib/llm-vendor.js');
              const vendor = readPreferredLlmVendor() || null;

              const resp = await api('/api/ai/convert-slide', {
                method: 'POST',
                body: JSON.stringify({
                  slide: { id: slide.id, type: slide.type, content: slide.content, notes: slide.notes || '' },
                  toType: target.type,
                  lang,
                  vendor,
                }),
              });

              if (resp?.slide) {
                slide.type = resp.slide.type;
                slide.content = resp.slide.content;
                if (resp.slide.notes) slide.notes = resp.slide.notes;
                markDirty?.();
                updateSelectedSlideListItem?.();
                rerenderEditor();
                rerenderPreview?.();
                toast.success(t('editor.slide.aiConvert.done', 'Converted successfully!'));
              } else {
                throw new Error(resp?.error || 'Unknown error');
              }
            } catch (e) {
              debugLog('[editor] AI convert slide failed', e);
              toast.error(t('editor.slide.aiConvert.failed', 'Conversion failed: {error}', { error: e?.message || String(e) }));
            }
          },
        })
      );
    }
    aiConvertDetails.append(aiConvertSummary, aiConvertMenu);
  }

  // Assemble menu items (filter out null entries to avoid "null" text in DOM)
  const menuItems = [
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: t('editor.slide.fillTranslation', 'Fill slide…'),
      title: t('editor.slide.fillTranslation.title', 'Fill this slide from the other language (with preview).'),
      onclick: async () => {
        actionsDetails.open = false;
        if (convertDetails) convertDetails.open = false;
        if (aiConvertDetails) aiConvertDetails.open = false;
        try {
          await onTranslateSlide?.({ slideId: slide.id });
        } catch (e) {
          debugLog('[editor] translate slide failed', e);
        }
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: t('editor.slideLibrary.save', 'Save to slide library…'),
      title: canSaveToLibrary
        ? t('editor.slideLibrary.save.title', 'Save this slide so you can reuse it later.')
        : t('editor.slideLibrary.save.disabled', "This slide is managed automatically and can't be saved."),
      disabled: !canSaveToLibrary,
      onclick: async () => {
        actionsDetails.open = false;
        if (convertDetails) convertDetails.open = false;
        if (aiConvertDetails) aiConvertDetails.open = false;
        await saveToLibrary();
      },
    }),
    convertDetails,
    aiConvertDetails,
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: t('editor.slide.duplicate', 'Duplicate'),
      onclick: () => {
        actionsDetails.open = false;
        if (convertDetails) convertDetails.open = false;
        if (aiConvertDetails) aiConvertDetails.open = false;
        const clone = structuredClone(slide);
        clone.id = newId();
        if (clone.type === 'poll-slide') {
          if (!clone.content || typeof clone.content !== 'object') clone.content = {};
          clone.content.pollId = newId();
        }
        pres.slides.splice(pres.slides.findIndex((s) => s.id === slide.id) + 1, 0, clone);
        setSelectedSlideId?.(clone.id);
        markDirty?.();
        rerenderSlideList?.();
        rerenderEditor();
        rerenderPreview?.();
      },
    }),
  ].filter(Boolean);
  actionsMenu.append(...menuItems);

  actionsDetails.append(actionsSummary, actionsMenu);

  // Delete button
  const btnDelete = h('button', {
    class: 'btn btn-danger',
    type: 'button',
    text: t('editor.slide.delete', 'Delete'),
    title: t('editor.slide.delete', 'Delete'),
    onclick: () => {
      if (!confirm(t('editor.slide.deleteConfirm', 'Delete this slide?'))) return;
      pres.slides = pres.slides.filter((s) => s.id !== slide.id);
      setSelectedSlideId?.(pres.slides?.[0]?.id || null);
      markDirty?.();
      rerenderSlideList?.();
      rerenderEditor();
      rerenderPreview?.();
    },
  });

  headerActions.append(btnDelete, actionsDetails);
  return headerActions;
}

export function createRerenderEditor({
  h,
  editorMount,
  pres,
  SLIDE_TYPES,
  api,
  toast = defaultToast,
  openSlideLibraryModal,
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
    fieldNumber,
    fieldTextarea,
    fieldEnum,
    fieldGrid,
    fieldBackground,
    fieldIconPicker,
    fieldImage,
    fieldTitleBgImage,
    fieldImages,
  } = fieldRenderers || {};

  return function rerenderEditor() {
    editorMount.innerHTML = '';
    const slide = pres.slides.find((s) => s.id === getSelectedSlideId?.());
    if (!slide) return;

    // Build header
    const header = h('div', { class: 'row spread editor-form-header' });
    header.append(
      h('div', {
        class: 'pill',
        text: t(
          SLIDE_TYPES[slide.type]?.labelKey || `slideType.${slide.type}.label`,
          SLIDE_TYPES[slide.type]?.label || slide.type
        ),
      }),
      buildHeaderActions({
        h,
        slide,
        pres,
        api,
        toast,
        SLIDE_TYPES,
        openSlideLibraryModal,
        setSelectedSlideId,
        markDirty,
        rerenderSlideList,
        rerenderEditor,
        rerenderPreview,
        updateSelectedSlideListItem,
        onTranslateSlide,
      })
    );
    editorMount.append(header);

    // Build form
    const def = SLIDE_TYPES[slide.type];
    const form = h('div', { class: 'stack editor-form' });
    const fieldByKey = new Map((def?.fields || []).map((f) => [f.key, f]));
    const used = new Set();

    // Accessibility fields (global) are tucked behind a toggle
    const hasA11yValue =
      Boolean(String(slide?.content?.a11yTitle || '').trim()) ||
      Boolean(String(slide?.content?.a11ySummary || '').trim());
    const a11yDetails = h('details', { class: 'editor-advanced' });
    if (hasA11yValue) a11yDetails.open = true;
    const a11ySummary = h('summary', {
      class: 'editor-advanced-summary',
      text: t('editor.slide.accessibility', 'Accessibility'),
      title: t('editor.slide.accessibility.title', 'Optional fields to improve screen-reader output and exports.'),
    });
    const a11yBody = h('div', { class: 'editor-advanced-body' });
    a11yDetails.append(a11ySummary, a11yBody);

    const renderField = createRenderField({
      h,
      pres,
      slide,
      def,
      PARTNER_LOGOS,
      fieldRenderers: {
        fieldText,
        fieldNumber,
        fieldTextarea,
        fieldEnum,
        fieldGrid,
        fieldBackground,
        fieldIconPicker,
        fieldImage,
        fieldImages,
      },
      markDirty,
      rerenderEditor,
      scheduleUiRefresh,
      updateSelectedSlideListItem,
      onTranslateField,
    });

    const isA11yFieldKey = (key) => key === 'a11yTitle' || key === 'a11ySummary';

    const add = (key) => {
      const f = fieldByKey.get(key);
      if (!f) return;
      const el = renderField(f);
      used.add(key);
      if (!el) return;
      if (isA11yFieldKey(key)) {
        a11yBody.append(el);
        return;
      }
      form.append(el);
    };

    // Route to appropriate slide form renderer
    renderSlideFormByType({
      h,
      form,
      slide,
      def,
      add,
      used,
      fieldByKey,
      renderField,
      fieldRenderers: {
        fieldGrid,
        fieldText,
        fieldTextarea,
        fieldIconPicker,
        fieldImage,
        fieldTitleBgImage,
      },
      markDirty,
      rerenderEditor,
      rerenderSlideList,
      rerenderPreview,
      scheduleUiRefresh,
    });

    // Add any remaining fields not handled by the type-specific form
    for (const f of def.fields || []) {
      if (!used.has(f.key)) add(f.key);
    }

    // Append accessibility toggle if it has content
    if (a11yBody.childNodes?.length) form.append(a11yDetails);

    editorMount.append(form);
  };
}
