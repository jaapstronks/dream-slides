export function renderLogoWallForm({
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
} = {}) {
  add('title');
  add('subtitle');

  const MAX = 12;
  const PLACEHOLDER_NAME = 'Logo';

  used.add('logoCount');
  for (let i = 1; i <= MAX; i += 1) {
    used.add(`logo${i}Image`);
    used.add(`logo${i}Name`);
    used.add(`logo${i}Alt`);
  }

  const controls = h('div', { class: 'stack' });
  controls.append(h('div', { class: 'field-label', text: "Logo's" }));
  const controlsRow = h('div', { class: 'row is-wrap' });

  const count = Math.max(
    1,
    Math.min(MAX, Number(slide.content?.logoCount || 1) || 1)
  );

  const ensureLogoPlaceholder = (i) => {
    const nameKey = `logo${i}Name`;
    if (!slide?.content || typeof slide.content !== 'object') return;
    if (!String(slide.content?.[nameKey] || '').trim())
      slide.content[nameKey] = PLACEHOLDER_NAME;
  };

  // Make a new slide immediately testable.
  ensureLogoPlaceholder(1);

  const setCount = (n) => {
    const next = Math.max(1, Math.min(MAX, Number(n) || 1));
    slide.content.logoCount = String(next);
    markDirty?.();
    rerenderEditor?.();
    scheduleUiRefresh?.();
  };

  const addLogo = () => {
    if (count >= MAX) return;
    ensureLogoPlaceholder(count + 1);
    setCount(count + 1);
  };

  controlsRow.append(
    h('button', {
      class: 'btn btn-secondary',
      text: '+ Logo toevoegen',
      disabled: count >= MAX,
      onclick: () => addLogo(),
    }),
    h('div', { class: 'pill', text: `${count} / ${MAX}` })
  );
  controls.append(controlsRow);
  form.append(controls);

  for (let i = 1; i <= count; i += 1) {
    const wrap = h('div', { class: 'stack card-group' });
    const header = h('div', { class: 'row spread card-group-header' });
    header.append(h('div', { class: 'card-group-title', text: `Logo ${i}` }));
    if (count > 1) {
      header.append(
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          title: `Logo ${i} verwijderen`,
          onclick: () => {
            const ok = removeLogoWallItemAtIndex?.(slide, i);
            if (!ok) return;
            markDirty?.();
            rerenderEditor?.();
            scheduleUiRefresh?.();
          },
        })
      );
    }
    wrap.append(header);

    const imgKey = `logo${i}Image`;
    const nameKey = `logo${i}Name`;
    const altKey = `logo${i}Alt`;

    const imgField = fieldImage(
      slide,
      { key: imgKey, label: 'Logo afbeelding', type: 'image' },
      (url) => {
        slide.content[imgKey] = url;
        markDirty?.();
        rerenderEditor?.();
        scheduleUiRefresh?.();
      }
    );

    const nameField = fieldText(
      'Naam',
      slide.content?.[nameKey] || '',
      (v) => {
        slide.content[nameKey] = v;
        markDirty?.();
        scheduleUiRefresh?.();
      }
    );

    wrap.append(imgField);
    const altField =
      typeof renderField === 'function'
        ? renderField({
            key: altKey,
            label: 'Alt text (optional)',
            type: 'string',
            required: false,
            maxLength: 180,
          })
        : null;
    wrap.append(fieldGrid([nameField, altField], 2));
    form.append(wrap);
  }
}







