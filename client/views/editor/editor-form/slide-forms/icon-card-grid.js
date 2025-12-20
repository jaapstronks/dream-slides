export function renderIconCardGridForm({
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
} = {}) {
  add('title');
  add('subtitle');

  used.add('cardCount');
  for (let i = 1; i <= 6; i += 1) {
    used.add(`card${i}Icon`);
    used.add(`card${i}Title`);
    used.add(`card${i}Body`);
  }

  const cardControls = h('div', { class: 'stack' });
  cardControls.append(h('div', { class: 'field-label', text: 'Kaarten' }));
  const controlsRow = h('div', {
    class: 'row',
    style: 'flex-wrap:wrap; align-items:center',
  });

  const count = Math.max(
    1,
    Math.min(6, Number(slide.content?.cardCount || 6) || 6)
  );

  const setCount = (n) => {
    const next = Math.max(1, Math.min(6, Number(n) || 1));
    slide.content.cardCount = String(next);
    markDirty?.();
    rerenderEditor?.();
    scheduleUiRefresh?.();
  };
  const addCard = () => {
    if (count >= 6) return;
    setCount(count + 1);
  };

  controlsRow.append(
    h('button', {
      class: 'btn btn-secondary',
      text: '+ Kaart toevoegen',
      disabled: count >= 6,
      onclick: () => addCard(),
    }),
    h('div', { class: 'pill', text: `${count} / 6` })
  );
  cardControls.append(controlsRow);
  form.append(cardControls);

  for (let i = 1; i <= count; i += 1) {
    const cardWrap = h('div', { class: 'stack card-group' });
    const cardHeader = h('div', {
      class: 'row spread card-group-header',
      style: 'align-items:center',
    });
    cardHeader.append(
      h('div', { class: 'card-group-title', text: `Kaart ${i}` })
    );
    if (count > 1) {
      cardHeader.append(
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          title: `Kaart ${i} verwijderen`,
          onclick: () => {
            const ok = removeIconGridCardAtIndex?.(slide, i);
            if (!ok) return;
            markDirty?.();
            rerenderEditor?.();
            scheduleUiRefresh?.();
          },
        })
      );
    }
    cardWrap.append(cardHeader);

    const iconKey = `card${i}Icon`;
    const titleKey = `card${i}Title`;
    const bodyKey = `card${i}Body`;

    const iconInput = fieldIconPicker(
      'Pictogram',
      slide.content?.[iconKey] || '',
      (v) => {
        slide.content[iconKey] = v;
        markDirty?.();
        scheduleUiRefresh?.();
      },
      { helpText: 'Zoek (EN), bv. lightbulb / gear / users.' }
    );

    const titleInput = fieldText(
      'Titel',
      slide.content?.[titleKey] || '',
      (v) => {
        slide.content[titleKey] = v;
        markDirty?.();
        scheduleUiRefresh?.();
      }
    );

    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:110px; resize:vertical',
    });
    ta.value = slide.content?.[bodyKey] || '';
    ta.addEventListener('input', () => {
      slide.content[bodyKey] = ta.value;
      markDirty?.();
      scheduleUiRefresh?.();
    });
    const bodyInput = h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: 'Tekst' }),
      ta,
    ]);

    cardWrap.append(fieldGrid([iconInput, titleInput], 2));
    cardWrap.append(bodyInput);
    form.append(cardWrap);

    used.add(iconKey);
    used.add(titleKey);
    used.add(bodyKey);
  }
}


