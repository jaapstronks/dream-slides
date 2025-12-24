import { t } from '../../../../lib/ui-i18n.js';

export function renderCardStackForm({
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
} = {}) {
  add('title');
  add('subtitle');

  used.add('cardCount');
  for (let i = 1; i <= 4; i += 1) {
    used.add(`card${i}Label`);
    used.add(`card${i}Body`);
  }

  const cardControls = h('div', { class: 'stack' });
  cardControls.append(
    h('div', {
      class: 'field-label',
      text: t('editor.cards.title', 'Cards'),
    })
  );
  const controlsRow = h('div', {
    class: 'row is-wrap',
  });

  const count = Math.max(
    1,
    Math.min(4, Number(slide.content?.cardCount || 4) || 4)
  );

  const setCount = (n) => {
    const next = Math.max(1, Math.min(4, Number(n) || 1));
    slide.content.cardCount = String(next);
    markDirty?.();
    rerenderEditor?.();
    scheduleUiRefresh?.();
  };
  const addCard = () => {
    if (count >= 4) return;
    setCount(count + 1);
  };

  controlsRow.append(
    h('button', {
      class: 'btn btn-secondary',
      text: t('editor.cards.add', '+ Add card'),
      disabled: count >= 4,
      onclick: () => addCard(),
    }),
    h('div', { class: 'pill', text: `${count} / 4` })
  );
  cardControls.append(controlsRow);
  form.append(cardControls);

  for (let i = 1; i <= count; i += 1) {
    const cardWrap = h('div', { class: 'stack card-group' });
    const cardHeader = h('div', {
      class: 'row spread card-group-header',
    });
    cardHeader.append(
      h('div', {
        class: 'card-group-title',
        text: t('editor.cards.cardN', 'Card {n}', { n: i }),
      })
    );
    if (count > 1) {
      cardHeader.append(
        h('button', {
          class: 'btn btn-danger',
          text: t('common.delete', 'Delete'),
          title: t('editor.cards.deleteTitle', 'Delete card {n}', { n: i }),
          onclick: () => {
            const ok = removeCardAtIndex?.(slide, i);
            if (!ok) return;
            markDirty?.();
            rerenderEditor?.();
            scheduleUiRefresh?.();
          },
        })
      );
    }
    cardWrap.append(cardHeader);

    const labelKey = `card${i}Label`;
    const bodyKey = `card${i}Body`;

    const labelInput = fieldText(
      t('editor.cards.label', 'Label'),
      slide.content?.[labelKey] || '',
      (v) => {
        slide.content[labelKey] = v;
        markDirty?.();
        scheduleUiRefresh?.();
      }
    );

    const ta = h('textarea', {
      class: 'form-input form-textarea-md',
    });
    ta.value = slide.content?.[bodyKey] || '';
    ta.addEventListener('input', () => {
      slide.content[bodyKey] = ta.value;
      markDirty?.();
      scheduleUiRefresh?.();
    });
    const bodyInput = h('div', { class: 'stack' }, [
      h('div', {
        class: 'field-label',
        text: t('editor.cards.bodyMarkdown', 'Body (Markdown)'),
      }),
      ta,
    ]);

    cardWrap.append(fieldGrid([labelInput, bodyInput], 2));
    form.append(cardWrap);

    used.add(labelKey);
    used.add(bodyKey);
  }
}


