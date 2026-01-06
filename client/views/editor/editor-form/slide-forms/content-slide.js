/**
 * Render form fields for content-slide type
 */
export function renderContentSlideForm({
  form,
  add,
  used,
  fieldByKey,
  renderField,
  fieldGrid,
}) {
  // Content slides benefit from keeping layout/background compact side-by-side.
  add('title');

  const layoutField = fieldByKey.get('layout');
  const bgField = fieldByKey.get('background');
  if (layoutField || bgField) {
    used.add('layout');
    used.add('background');
    const layoutEl = layoutField ? renderField(layoutField) : null;
    const bgEl = bgField ? renderField(bgField) : null;
    const row = fieldGrid([layoutEl, bgEl], 2);
    if (row) form.append(row);
  }

  add('body');
}

/**
 * Render form fields for lijstje-slide type (list slide)
 */
export function renderLijstjeSlideForm({
  form,
  add,
  used,
  fieldByKey,
  renderField,
  fieldGrid,
}) {
  add('title');
  add('subtitle');

  const variantField = fieldByKey.get('variant');
  const bgField = fieldByKey.get('background');
  if (variantField || bgField) {
    used.add('variant');
    used.add('background');
    const vEl = variantField ? renderField(variantField) : null;
    const bgEl = bgField ? renderField(bgField) : null;
    const row = fieldGrid([vEl, bgEl], 2);
    if (row) form.append(row);
  }

  add('items');
}
