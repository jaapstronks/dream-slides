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
import { newId } from '../../lib/id.js';
import { debugLog } from '../../lib/debug.js';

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
            } catch (e) {
              debugLog('[editor] translate slide failed', e);
              // ignore; editor handles toast
            }
          },
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: 'Dupliceren',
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
    });

    const fieldByKey = new Map(
      (def?.fields || []).map((f) => [f.key, f])
    );
    const used = new Set();
    const renderField = createRenderField({
      h,
      pres,
      slide,
      def,
      PARTNER_LOGOS,
      fieldRenderers: {
        fieldText,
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

    const add = (key) => {
      const f = fieldByKey.get(key);
      if (!f) return;
      const el = renderField(f);
      if (el) form.append(el);
      used.add(key);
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
    } else if (slide.type === 'image-text-slide') {
      // Image+text: keep the two small layout toggles side-by-side.
      add('image');
      add('caption');
      add('altNl');
      add('altEn');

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

    editorMount.append(form);
  };
}
