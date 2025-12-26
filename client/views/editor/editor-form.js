import {
  removeCardAtIndex,
  removeIconGridCardAtIndex,
  removeTeamCardAtIndex,
  removeLogoWallItemAtIndex,
} from './editor-form/cards.js';
import { createRenderField } from './editor-form/render-field.js';
import { renderFollowInviteForm } from './editor-form/slide-forms/follow-invite.js';
import { renderCardStackForm } from './editor-form/slide-forms/card-stack.js';
import { renderIconCardGridForm } from './editor-form/slide-forms/icon-card-grid.js';
import { renderChartSlideForm } from './editor-form/slide-forms/chart.js';
import { renderTableSlideForm } from './editor-form/slide-forms/table.js';
import { renderTeamCardsForm } from './editor-form/slide-forms/team-cards.js';
import { renderLogoWallForm } from './editor-form/slide-forms/logo-wall.js';
import { renderImagePositionPicker } from './editor-form/image-position-picker.js';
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
    const slide = pres.slides.find(
      (s) => s.id === getSelectedSlideId?.()
    );
    if (!slide) return;
    const isFollowInviteSlide =
      slide.type === 'follow-invite-slide';

    const header = h('div', { class: 'row spread editor-form-header' });
    const headerActions = h('div', { class: 'row editor-form-header-actions' });
    header.append(
      h('div', {
        class: 'pill',
        text: t(
          SLIDE_TYPES[slide.type]?.labelKey || `slideType.${slide.type}.label`,
          SLIDE_TYPES[slide.type]?.label || slide.type
        ),
      }),
      headerActions
    );

    const canSaveToLibrary = !!api && !isFollowInviteSlide;
    const saveToLibrary = async () => {
      if (!api) return;
      const suggested = slidePrimaryLabel(slide, SLIDE_TYPES);
      // eslint-disable-next-line no-alert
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
        toast.success(
          t('editor.slideLibrary.save.done', 'Saved to personal slide library.')
        );
        // Make it obvious where it went + allow immediate verification.
        openSlideLibraryModal?.({
          initialScope: 'personal',
          initialQuery: name,
          allowInsert: true,
        });
      } catch (e) {
        toast.error(String(e?.message || e));
      }
    };
    if (!isFollowInviteSlide) {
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
      const actionsMenu = h('div', {
        class: 'dropdown-menu dropdown-menu-right',
      });

      // Conversion: offer best-effort targets as a nested submenu (less prominent than before).
      const convertible = getConvertibleSlideTypes(slide, {
        slideTypes: SLIDE_TYPES,
      });
      const defFor = (type) => SLIDE_TYPES?.[type] || null;
      const typeLabel = (type) => {
        const def = defFor(type);
        return t(def?.labelKey || `slideType.${type}.label`, def?.label || type);
      };
      let convertDetails = null;
      if (convertible.length) {
        convertDetails = h('details', {
          class: 'dropdown dropdown-submenu',
        });
        const convertSummary = h(
          'summary',
          {
            class: 'dropdown-item dropdown-trigger',
            title: t(
              'editor.slide.convert.title',
              'Convert this slide to a different type (best-effort).'
            ),
          },
          [
            h('span', { text: t('editor.slide.convert', 'Convert…') }),
            h('span', {
              class: 'dropdown-submenu-caret',
              text: '›',
              'aria-hidden': 'true',
            }),
          ]
        );
        const convertMenu = h('div', {
          class: 'dropdown-menu dropdown-submenu-menu',
        });
        for (const toType of convertible) {
          convertMenu.append(
            h('button', {
              class: 'dropdown-item',
              type: 'button',
              text: typeLabel(toType),
              onclick: () => {
                actionsDetails.open = false;
                convertDetails.open = false;

                const lossy = getConversionLossyKeys(slide, toType, {
                  slideTypes: SLIDE_TYPES,
                });
                if (lossy.length) {
                  // eslint-disable-next-line no-alert
                  const ok = confirm(
                    t(
                      'editor.slide.convert.confirmLossy',
                      'Convert “{from}” → “{to}”?\n\nThis will remove some fields:\n{fields}\n\n(Notes are kept.)',
                      {
                        from: typeLabel(slide.type),
                        to: typeLabel(toType),
                        fields: lossy.map((k) => `- ${k}`).join('\n'),
                      }
                    )
                  );
                  if (!ok) return;
                }

                try {
                  const lang =
                    pres?.i18n?.active === 'en-GB' ? 'en-GB' : 'nl';
                  const next = convertSlideToType(slide, toType, {
                    slideTypes: SLIDE_TYPES,
                    lang,
                  });
                  slide.type = next.type;
                  slide.content = next.content;
                  markDirty?.();
                  updateSelectedSlideListItem?.();
                  rerenderEditor();
                  rerenderPreview?.();
                } catch (e) {
                  debugLog('[editor] convert slide failed', e);
                  // eslint-disable-next-line no-alert
                  alert(String(e?.message || e));
                }
              },
            })
          );
        }
        convertDetails.append(convertSummary, convertMenu);
      }

      actionsMenu.append(
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: t('editor.slide.fillTranslation', 'Fill slide…'),
          title: t(
            'editor.slide.fillTranslation.title',
            'Fill this slide from the other language (with preview).'
          ),
          onclick: async () => {
            actionsDetails.open = false;
            if (convertDetails) convertDetails.open = false;
            try {
              await onTranslateSlide?.({ slideId: slide.id });
            } catch (e) {
              debugLog('[editor] translate slide failed', e);
              // ignore; editor handles toast
            }
          },
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: t('editor.slideLibrary.save', 'Save to slide library…'),
          title: canSaveToLibrary
            ? t(
                'editor.slideLibrary.save.title',
                'Save this slide so you can reuse it later.'
              )
            : t(
                'editor.slideLibrary.save.disabled',
                'This slide is managed automatically and can’t be saved.'
              ),
          disabled: !canSaveToLibrary,
          onclick: async () => {
            actionsDetails.open = false;
            if (convertDetails) convertDetails.open = false;
            await saveToLibrary();
          },
        }),
        convertDetails,
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: t('editor.slide.duplicate', 'Duplicate'),
          onclick: () => {
            actionsDetails.open = false;
            if (convertDetails) convertDetails.open = false;
            const clone = structuredClone(slide);
            clone.id = newId();
            if (clone.type === 'poll-slide') {
              const nextPollId = newId();
              if (!clone.content || typeof clone.content !== 'object')
                clone.content = {};
              clone.content.pollId = nextPollId;
            }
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
        })
      );

      actionsDetails.append(actionsSummary, actionsMenu);
      const btnDelete = h('button', {
        class: 'btn btn-danger',
        type: 'button',
        text: t('editor.slide.delete', 'Delete'),
        title: t('editor.slide.delete', 'Delete'),
        onclick: () => {
          if (
            !confirm(
              t('editor.slide.deleteConfirm', 'Delete this slide?')
            )
          )
            return;
          pres.slides = pres.slides.filter((s) => s.id !== slide.id);
          setSelectedSlideId?.(pres.slides?.[0]?.id || null);
          markDirty?.();
          rerenderSlideList?.();
          rerenderEditor();
          rerenderPreview?.();
        },
      });
      headerActions.append(btnDelete);
      headerActions.append(actionsDetails);
    } else {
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
    }

    editorMount.append(header);

    const def = SLIDE_TYPES[slide.type];
    const form = h('div', {
      class: 'stack editor-form',
    });

    const fieldByKey = new Map(
      (def?.fields || []).map((f) => [f.key, f])
    );
    const used = new Set();

    // Accessibility fields (global) are intentionally tucked behind a toggle.
    // (We append the toggle at the bottom of the form, after all other fields.)
    const hasA11yValue =
      Boolean(String(slide?.content?.a11yTitle || '').trim()) ||
      Boolean(String(slide?.content?.a11ySummary || '').trim());
    const a11yDetails = h('details', { class: 'editor-advanced' });
    if (hasA11yValue) a11yDetails.open = true;
    const a11ySummary = h('summary', {
      class: 'editor-advanced-summary',
      text: t('editor.slide.accessibility', 'Accessibility'),
      title: t(
        'editor.slide.accessibility.title',
        'Optional fields to improve screen-reader output and exports.'
      ),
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

      // Hide global accessibility fields behind a toggle.
      if (isA11yFieldKey(key)) {
        a11yBody.append(el);
        return;
      }

      form.append(el);
    };

    // Special-case ordering / custom UIs per slide type.
    if (slide.type === 'follow-invite-slide') {
      renderFollowInviteForm({
        h,
        form,
        slide,
        fieldText,
        fieldTextarea,
        markDirty,
        rerenderSlideList,
        rerenderPreview,
        scheduleUiRefresh,
      });
    } else if (slide.type === 'card-stack-slide') {
      renderCardStackForm({
        h,
        form,
        slide,
        add,
        used,
        fieldGrid,
        fieldText,
        markDirty,
        rerenderEditor,
        scheduleUiRefresh,
        removeCardAtIndex,
      });
    } else if (slide.type === 'icon-card-grid-slide') {
      renderIconCardGridForm({
        h,
        form,
        slide,
        add,
        used,
        fieldGrid,
        fieldText,
        fieldIconPicker,
        markDirty,
        rerenderEditor,
        scheduleUiRefresh,
        removeIconGridCardAtIndex,
      });
    } else if (slide.type === 'team-cards-slide') {
      renderTeamCardsForm({
        h,
        form,
        slide,
        add,
        used,
        renderField,
        fieldGrid,
        fieldText,
        fieldImage,
        markDirty,
        rerenderEditor,
        scheduleUiRefresh,
        removeTeamCardAtIndex,
      });
    } else if (slide.type === 'logo-wall-slide') {
      renderLogoWallForm({
        h,
        form,
        slide,
        add,
        used,
        renderField,
        fieldGrid,
        fieldText,
        fieldImage,
        markDirty,
        rerenderEditor,
        scheduleUiRefresh,
        removeLogoWallItemAtIndex,
      });
    } else if (slide.type === 'title-slide') {
      // Universal title slide
      add('title');
      add('subtitle');
      add('byline');
      add('attribution');

      // Background + logo corner are compact controls; keep them half-width.
      const bgField = fieldByKey.get('background');
      const logoCornerField = fieldByKey.get('logoCorner');
      if (bgField || logoCornerField) {
        used.add('background');
        used.add('logoCorner');
        const bgEl = bgField ? renderField(bgField) : null;
        const logoEl = logoCornerField ? renderField(logoCornerField) : null;
        const row = fieldGrid([bgEl, logoEl], 2);
        if (row) form.append(row);
      }

      // Custom ordered UI for background image selection (optional).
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
      add('bgAlt');
    } else if (slide.type === 'ciiic-title-slide') {
      // CIIIC-specific title slide (legacy design)
      add('title');
      add('subtitle');
      // Background is a compact control; keep it half-width.
      const bgField = fieldByKey.get('background');
      if (bgField) {
        used.add('background');
        const bgEl = renderField(bgField);
        if (bgEl) {
          bgEl.classList.add('editor-field-half');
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
      add('bgAlt');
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
      renderChartSlideForm({
        h,
        form,
        slide,
        add,
        used,
        fieldByKey,
        renderField,
        fieldGrid,
        markDirty,
        rerenderEditor,
        scheduleUiRefresh,
      });
    } else if (slide.type === 'table-slide') {
      renderTableSlideForm({
        h,
        form,
        slide,
        add,
        used,
        fieldByKey,
        renderField,
        fieldGrid,
        markDirty,
        rerenderEditor,
        scheduleUiRefresh,
      });
    } else if (slide.type === 'image-slide') {
      // Image slide: focus picker is much nicer UX than raw X/Y inputs.
      add('title');
      add('subtitle');
      add('image');
      add('caption');
      add('imageRole');
      if (String(slide?.content?.imageRole || 'content') !== 'decorative') {
        add('alt');
      }
      add('layout');

      const fxField = fieldByKey.get('focusX');
      const fyField = fieldByKey.get('focusY');
      if (fxField || fyField) {
        used.add('focusX');
        used.add('focusY');
        const isCropping =
          String(slide?.content?.layout || 'full') !== 'centered';
        const el = renderImagePositionPicker({
          h,
          mode: isCropping ? 'cover' : 'contain',
          imageUrl: slide?.content?.image,
          containerSelector:
            '.preview-panel .thumb.is-clickable-preview .slide-image-centered .frame',
          focusX: slide?.content?.focusX,
          focusY: slide?.content?.focusY,
          onChange: ({ focusX, focusY } = {}) => {
            slide.content.focusX = focusX;
            slide.content.focusY = focusY;
            markDirty?.();
            scheduleUiRefresh?.();
          },
        });
        if (el) form.append(el);
      }
    } else if (slide.type === 'image-text-slide') {
      // Image+text: keep the two small layout toggles side-by-side.
      add('image');
      add('caption');
      add('imageRole');
      if (String(slide?.content?.imageRole || 'content') !== 'decorative') {
        add('alt');
      }

      const sideField = fieldByKey.get('imageSide');
      const fitField = fieldByKey.get('imageFit');
      if (sideField || fitField) {
        used.add('imageSide');
        used.add('imageFit');
        const sideEl = sideField ? renderField(sideField) : null;
        const fitEl = fitField ? renderField(fitField) : null;
        const row = fieldGrid([sideEl, fitEl], 2);
        if (row) form.append(row);
      }

      const fxField = fieldByKey.get('focusX');
      const fyField = fieldByKey.get('focusY');
      if (fxField || fyField) {
        used.add('focusX');
        used.add('focusY');
        const isCropping =
          String(slide?.content?.imageFit || 'cover') !== 'contain';
        const el = renderImagePositionPicker({
          h,
          mode: isCropping ? 'cover' : 'contain',
          imageUrl: slide?.content?.image,
          containerSelector:
            '.preview-panel .thumb.is-clickable-preview .slide-image-text.is-image-contain .frame',
          focusX: slide?.content?.focusX,
          focusY: slide?.content?.focusY,
          onChange: ({ focusX, focusY } = {}) => {
            slide.content.focusX = focusX;
            slide.content.focusY = focusY;
            markDirty?.();
            scheduleUiRefresh?.();
          },
        });
        if (el) form.append(el);
      }

      add('title');
      add('body');
      add('background');
    } else if (slide.type === 'kpi-metrics-slide') {
      add('title');

      const accentField = fieldByKey.get('accent');
      const bgField = fieldByKey.get('background');
      const countUpField = fieldByKey.get('countUp');
      if (accentField || bgField || countUpField) {
        used.add('accent');
        used.add('background');
        used.add('countUp');
        const aEl = accentField ? renderField(accentField) : null;
        const bgEl = bgField ? renderField(bgField) : null;
        const cEl = countUpField ? renderField(countUpField) : null;
        const row1 = fieldGrid([aEl, bgEl], 2);
        const row2 = fieldGrid([cEl], 1);
        if (row1) form.append(row1);
        if (row2) form.append(row2);
      }

      add('metrics');
    } else {
      for (const f of def.fields || []) add(f.key);
    }

    for (const f of def.fields || []) {
      if (!used.has(f.key)) add(f.key);
    }

    // If a slide type ever omits the global fields, don’t show an empty toggle.
    // Otherwise, append at the bottom of the form.
    if (a11yBody.childNodes?.length) form.append(a11yDetails);

    editorMount.append(form);
  };
}
