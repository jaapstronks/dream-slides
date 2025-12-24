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
    if (!isFollowInviteSlide) {
      headerActions.append(
        h('button', {
          class: 'btn btn-secondary',
          text: t('editor.slide.fillTranslation', 'Fill slide…'),
          title: t(
            'editor.slide.fillTranslation.title',
            'Fill this slide from the other language (with preview).'
          ),
          onclick: async () => {
            try {
              await onTranslateSlide?.({ slideId: slide.id });
            } catch (e) {
              debugLog('[editor] translate slide failed', e);
              // ignore; editor handles toast
            }
          },
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: t('editor.slide.duplicate', 'Duplicate'),
          onclick: () => {
            const clone = structuredClone(slide);
            clone.id = newId();
            if (clone.type === 'poll-slide') {
              const nextPollId = newId();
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
          text: t('editor.slide.delete', 'Delete'),
          onclick: () => {
            if (
              !confirm(
                t(
                  'editor.slide.deleteConfirm',
                  'Delete this slide?'
                )
              )
            )
              return;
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
