import { renderImagePositionPicker } from '../image-position-picker.js';

/**
 * Render form fields for image-slide type
 */
export function renderImageSlideForm({
  h,
  form,
  slide,
  add,
  used,
  fieldByKey,
  fieldGrid,
  markDirty,
  scheduleUiRefresh,
}) {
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
    const isCropping = String(slide?.content?.layout || 'full') !== 'centered';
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
}

/**
 * Render form fields for image-text-slide type
 */
export function renderImageTextSlideForm({
  h,
  form,
  slide,
  add,
  used,
  fieldByKey,
  renderField,
  fieldGrid,
  markDirty,
  scheduleUiRefresh,
}) {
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
    const isCropping = String(slide?.content?.imageFit || 'cover') !== 'contain';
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
}
