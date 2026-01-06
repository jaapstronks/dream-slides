import { t } from '../../../../lib/ui-i18n.js';

export function renderTextBlocksForm({
  h,
  form,
  slide,
  add,
  used,
  fieldGrid,
  fieldText,
  fieldTextarea,
  fieldEnum,
  markDirty,
  rerenderEditor,
  scheduleUiRefresh,
} = {}) {
  // Title and subtitle
  add('title');
  add('subtitle');

  // Mark all row fields as used (we'll render them ourselves)
  for (let row = 1; row <= 3; row++) {
    used.add(`row${row}Count`);
    used.add(`row${row}Color`);
    used.add(`row${row}Enabled`);
    used.add(`row${row}Title`);
    for (let block = 1; block <= 6; block++) {
      used.add(`row${row}Block${block}Title`);
      used.add(`row${row}Block${block}Body`);
    }
  }
  used.add('arrow1');
  used.add('arrow2');

  // Helper to render a row section
  function renderRowSection(rowNum, isOptional = false) {
    const isEnabled = rowNum === 1 || slide.content?.[`row${rowNum}Enabled`] === 'yes';
    const count = Math.max(1, Math.min(6, Number(slide.content?.[`row${rowNum}Count`] || 3)));
    const color = slide.content?.[`row${rowNum}Color`] || 'yellow';

    const rowSection = h('div', { class: 'stack card-group' });

    // Row header with title and controls
    const rowHeader = h('div', { class: 'row spread card-group-header' });

    if (isOptional) {
      // Enable/disable toggle for optional rows
      const enableLabel = h('label', { class: 'row gap-sm' });
      const enableCheckbox = h('input', {
        type: 'checkbox',
        checked: isEnabled,
        onchange: () => {
          slide.content[`row${rowNum}Enabled`] = enableCheckbox.checked ? 'yes' : 'no';
          markDirty?.();
          rerenderEditor?.();
          scheduleUiRefresh?.();
        },
      });
      enableLabel.append(
        enableCheckbox,
        h('span', {
          class: 'card-group-title',
          text: t(`editor.textBlocks.row${rowNum}`, `Row ${rowNum}`),
        })
      );
      rowHeader.append(enableLabel);
    } else {
      rowHeader.append(
        h('div', {
          class: 'card-group-title',
          text: t(`editor.textBlocks.row${rowNum}`, `Row ${rowNum}`),
        })
      );
    }

    rowSection.append(rowHeader);

    if (!isEnabled) {
      form.append(rowSection);
      return;
    }

    // Row title field (only for rows 2 and 3)
    if (rowNum > 1) {
      const titleInput = fieldText(
        t('editor.textBlocks.rowTitle', 'Row heading (optional)'),
        slide.content?.[`row${rowNum}Title`] || '',
        (v) => {
          slide.content[`row${rowNum}Title`] = v;
          markDirty?.();
          scheduleUiRefresh?.();
        }
      );
      rowSection.append(titleInput);
    }

    // Row controls: count and color
    const controlsRow = h('div', { class: 'row gap-md' });

    // Block count selector
    const countLabel = h('div', { class: 'stack flex-1' });
    countLabel.append(
      h('div', { class: 'field-label', text: t('editor.textBlocks.blockCount', 'Blocks') })
    );
    const countSelect = h('select', { class: 'form-select' });
    for (let i = 1; i <= 6; i++) {
      const opt = h('option', { value: String(i), text: String(i) });
      if (i === count) opt.selected = true;
      countSelect.append(opt);
    }
    countSelect.addEventListener('change', () => {
      slide.content[`row${rowNum}Count`] = countSelect.value;
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    });
    countLabel.append(countSelect);
    controlsRow.append(countLabel);

    // Color selector
    const colorLabel = h('div', { class: 'stack flex-1' });
    colorLabel.append(
      h('div', { class: 'field-label', text: t('editor.textBlocks.color', 'Color') })
    );
    const colorSelect = h('select', { class: 'form-select' });
    const colorOptions = [
      { value: 'yellow', label: t('editor.textBlocks.colorYellow', 'Yellow') },
      { value: 'black', label: t('editor.textBlocks.colorBlack', 'Black') },
    ];
    for (const opt of colorOptions) {
      const option = h('option', { value: opt.value, text: opt.label });
      if (opt.value === color) option.selected = true;
      colorSelect.append(option);
    }
    colorSelect.addEventListener('change', () => {
      slide.content[`row${rowNum}Color`] = colorSelect.value;
      markDirty?.();
      scheduleUiRefresh?.();
    });
    colorLabel.append(colorSelect);
    controlsRow.append(colorLabel);

    rowSection.append(controlsRow);

    // Block fields
    for (let i = 1; i <= count; i++) {
      const blockWrap = h('div', { class: 'stack block-fields' });

      const blockHeader = h('div', {
        class: 'field-label',
        text: t('editor.textBlocks.blockN', 'Block {n}', { n: i }),
      });
      blockWrap.append(blockHeader);

      const titleKey = `row${rowNum}Block${i}Title`;
      const bodyKey = `row${rowNum}Block${i}Body`;

      const titleInput = h('input', {
        type: 'text',
        class: 'form-input',
        placeholder: t('editor.textBlocks.blockTitle', 'Title (optional)'),
        value: slide.content?.[titleKey] || '',
      });
      titleInput.addEventListener('input', () => {
        slide.content[titleKey] = titleInput.value;
        markDirty?.();
        scheduleUiRefresh?.();
      });

      const bodyInput = h('textarea', {
        class: 'form-input form-textarea-sm',
        placeholder: t('editor.textBlocks.blockBody', 'Body text'),
      });
      bodyInput.value = slide.content?.[bodyKey] || '';
      bodyInput.addEventListener('input', () => {
        slide.content[bodyKey] = bodyInput.value;
        markDirty?.();
        scheduleUiRefresh?.();
      });

      const fieldRow = fieldGrid
        ? fieldGrid([
            h('div', { class: 'stack' }, [titleInput]),
            h('div', { class: 'stack' }, [bodyInput]),
          ], 2)
        : h('div', { class: 'row gap-md' }, [
            h('div', { class: 'stack flex-1' }, [titleInput]),
            h('div', { class: 'stack flex-1' }, [bodyInput]),
          ]);

      blockWrap.append(fieldRow);
      rowSection.append(blockWrap);
    }

    form.append(rowSection);
  }

  // Helper to render arrow selector
  function renderArrowSelector(arrowNum) {
    const nextRowNum = arrowNum + 1;
    const nextRowEnabled = slide.content?.[`row${nextRowNum}Enabled`] === 'yes';

    // Only show arrow selector if the next row is enabled
    if (!nextRowEnabled) return;

    const arrowKey = `arrow${arrowNum}`;
    const arrowValue = slide.content?.[arrowKey] || 'none';

    const arrowSection = h('div', { class: 'stack' });
    const arrowLabel = h('div', { class: 'field-label', text: t('editor.textBlocks.arrow', 'Arrow') });
    arrowSection.append(arrowLabel);

    const arrowSelect = h('select', { class: 'form-select' });
    const arrowOptions = [
      { value: 'none', label: t('editor.textBlocks.arrowNone', 'None') },
      { value: 'down', label: t('editor.textBlocks.arrowDown', 'Down ↓') },
      { value: 'up', label: t('editor.textBlocks.arrowUp', 'Up ↑') },
    ];
    for (const opt of arrowOptions) {
      const option = h('option', { value: opt.value, text: opt.label });
      if (opt.value === arrowValue) option.selected = true;
      arrowSelect.append(option);
    }
    arrowSelect.addEventListener('change', () => {
      slide.content[arrowKey] = arrowSelect.value;
      markDirty?.();
      scheduleUiRefresh?.();
    });
    arrowSection.append(arrowSelect);

    form.append(arrowSection);
  }

  // Render Row 1 (always visible)
  renderRowSection(1, false);

  // Arrow 1 and Row 2
  renderArrowSelector(1);
  renderRowSection(2, true);

  // Arrow 2 and Row 3
  renderArrowSelector(2);
  renderRowSection(3, true);
}
