/**
 * Render form fields for title-slide type (universal title slide)
 */
export function renderTitleSlideForm({
  form,
  slide,
  add,
  used,
  fieldByKey,
  renderField,
  fieldGrid,
  fieldTitleBgImage,
  markDirty,
  rerenderEditor,
  scheduleUiRefresh,
}) {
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
}

/**
 * Render form fields for ciiic-title-slide type (legacy CIIIC design)
 */
export function renderCiiicTitleSlideForm({
  form,
  slide,
  add,
  used,
  fieldByKey,
  renderField,
  fieldTitleBgImage,
  markDirty,
  rerenderEditor,
  scheduleUiRefresh,
}) {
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
}
