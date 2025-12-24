export function renderTeamCardsForm({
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
} = {}) {
  add('title');
  add('subtitle');

  const MAX = 12;
  const PLACEHOLDER_NAME = 'Naam';
  const PLACEHOLDER_BYLINE = 'Rol / byline';

  used.add('cardCount');
  for (let i = 1; i <= MAX; i += 1) {
    used.add(`card${i}Image`);
    used.add(`card${i}Alt`);
    used.add(`card${i}Name`);
    used.add(`card${i}Byline`);
  }

  const cardControls = h('div', { class: 'stack' });
  cardControls.append(h('div', { class: 'field-label', text: 'Personen' }));
  const controlsRow = h('div', { class: 'row is-wrap' });

  const count = Math.max(
    1,
    Math.min(MAX, Number(slide.content?.cardCount || 1) || 1)
  );

  const ensureCardPlaceholders = (i) => {
    const nameKey = `card${i}Name`;
    const bylineKey = `card${i}Byline`;
    if (!slide?.content || typeof slide.content !== 'object') return;
    if (!String(slide.content?.[nameKey] || '').trim())
      slide.content[nameKey] = PLACEHOLDER_NAME;
    if (!String(slide.content?.[bylineKey] || '').trim())
      slide.content[bylineKey] = PLACEHOLDER_BYLINE;
  };

  // If a slide is created/imported with a single empty slot, make it testable by default.
  ensureCardPlaceholders(1);

  const setCount = (n) => {
    const next = Math.max(1, Math.min(MAX, Number(n) || 1));
    slide.content.cardCount = String(next);
    markDirty?.();
    rerenderEditor?.();
    scheduleUiRefresh?.();
  };
  const addCard = () => {
    if (count >= MAX) return;
    // Initialize the new card so it renders immediately (better UX/testing).
    ensureCardPlaceholders(count + 1);
    setCount(count + 1);
  };

  controlsRow.append(
    h('button', {
      class: 'btn btn-secondary',
      text: '+ Persoon toevoegen',
      disabled: count >= MAX,
      onclick: () => addCard(),
    }),
    h('div', { class: 'pill', text: `${count} / ${MAX}` })
  );
  cardControls.append(controlsRow);
  form.append(cardControls);

  for (let i = 1; i <= count; i += 1) {
    const cardWrap = h('div', { class: 'stack card-group' });
    const cardHeader = h('div', { class: 'row spread card-group-header' });
    cardHeader.append(h('div', { class: 'card-group-title', text: `Persoon ${i}` }));
    if (count > 1) {
      cardHeader.append(
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          title: `Persoon ${i} verwijderen`,
          onclick: () => {
            const ok = removeTeamCardAtIndex?.(slide, i);
            if (!ok) return;
            markDirty?.();
            rerenderEditor?.();
            scheduleUiRefresh?.();
          },
        })
      );
    }
    cardWrap.append(cardHeader);

    const imgKey = `card${i}Image`;
    const altKey = `card${i}Alt`;
    const nameKey = `card${i}Name`;
    const bylineKey = `card${i}Byline`;

    const imgField = fieldImage(
      slide,
      { key: imgKey, label: 'Foto', type: 'image' },
      (url) => {
        slide.content[imgKey] = url;
        markDirty?.();
        rerenderEditor?.();
        scheduleUiRefresh?.();
      }
    );
    const nameField = fieldText('Naam', slide.content?.[nameKey] || '', (v) => {
      slide.content[nameKey] = v;
      markDirty?.();
      scheduleUiRefresh?.();
    });
    const bylineField = fieldText(
      'Byline',
      slide.content?.[bylineKey] || '',
      (v) => {
        slide.content[bylineKey] = v;
        markDirty?.();
        scheduleUiRefresh?.();
      }
    );

    cardWrap.append(imgField);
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
    cardWrap.append(fieldGrid([nameField, bylineField], 2));
    if (altField) cardWrap.append(altField);
    form.append(cardWrap);
  }
}


