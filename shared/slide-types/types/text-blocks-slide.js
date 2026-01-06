import { esc } from '../helpers.js';
import { markdownToSafeHtml } from '../../markdown.js';

function generateBlockFields(rowNum) {
  const fields = [];
  for (let i = 1; i <= 6; i++) {
    fields.push({
      key: `row${rowNum}Block${i}Title`,
      label: `Row ${rowNum} Block ${i} title`,
      type: 'string',
      required: false,
      maxLength: 80,
    });
    fields.push({
      key: `row${rowNum}Block${i}Body`,
      label: `Row ${rowNum} Block ${i} body`,
      type: 'markdown',
      required: false,
      maxLength: 500,
    });
  }
  return fields;
}

function generateDefaultBlocks(rowNum, count, lang) {
  const defaults = {};
  const blockLabels = lang === 'nl'
    ? ['Blok', 'Tekst hier']
    : ['Block', 'Text here'];
  for (let i = 1; i <= count; i++) {
    defaults[`row${rowNum}Block${i}Title`] = `${blockLabels[0]} ${i}`;
    defaults[`row${rowNum}Block${i}Body`] = blockLabels[1];
  }
  return defaults;
}

export default {
  label: 'Text blocks',
  fields: [
    // Header
    {
      key: 'title',
      label: 'Title',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'subtitle',
      label: 'Subtitle',
      type: 'string',
      required: false,
      maxLength: 200,
    },

    // Row 1 (always visible)
    {
      key: 'row1Count',
      label: 'Row 1 blocks',
      type: 'enum',
      required: false,
      options: ['1', '2', '3', '4', '5', '6'],
    },
    {
      key: 'row1Color',
      label: 'Row 1 color',
      type: 'enum',
      required: false,
      options: [
        { value: 'yellow', label: 'Yellow' },
        { value: 'black', label: 'Black' },
      ],
    },
    ...generateBlockFields(1),

    // Arrow 1 (between row 1 and 2)
    {
      key: 'arrow1',
      label: 'Arrow after row 1',
      type: 'enum',
      required: false,
      options: [
        { value: 'none', label: 'None' },
        { value: 'down', label: 'Down' },
        { value: 'up', label: 'Up' },
      ],
    },

    // Row 2 (optional)
    {
      key: 'row2Enabled',
      label: 'Row 2',
      type: 'enum',
      required: false,
      options: [
        { value: 'no', label: 'Disabled' },
        { value: 'yes', label: 'Enabled' },
      ],
    },
    {
      key: 'row2Title',
      label: 'Row 2 heading',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'row2Count',
      label: 'Row 2 blocks',
      type: 'enum',
      required: false,
      options: ['1', '2', '3', '4', '5', '6'],
    },
    {
      key: 'row2Color',
      label: 'Row 2 color',
      type: 'enum',
      required: false,
      options: [
        { value: 'yellow', label: 'Yellow' },
        { value: 'black', label: 'Black' },
      ],
    },
    ...generateBlockFields(2),

    // Arrow 2 (between row 2 and 3)
    {
      key: 'arrow2',
      label: 'Arrow after row 2',
      type: 'enum',
      required: false,
      options: [
        { value: 'none', label: 'None' },
        { value: 'down', label: 'Down' },
        { value: 'up', label: 'Up' },
      ],
    },

    // Row 3 (optional)
    {
      key: 'row3Enabled',
      label: 'Row 3',
      type: 'enum',
      required: false,
      options: [
        { value: 'no', label: 'Disabled' },
        { value: 'yes', label: 'Enabled' },
      ],
    },
    {
      key: 'row3Title',
      label: 'Row 3 heading',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'row3Count',
      label: 'Row 3 blocks',
      type: 'enum',
      required: false,
      options: ['1', '2', '3', '4', '5', '6'],
    },
    {
      key: 'row3Color',
      label: 'Row 3 color',
      type: 'enum',
      required: false,
      options: [
        { value: 'yellow', label: 'Yellow' },
        { value: 'black', label: 'Black' },
      ],
    },
    ...generateBlockFields(3),
  ],

  defaultsByLang: {
    nl: {
      title: 'Tekstblokken',
      subtitle: '',
      row1Count: '3',
      row1Color: 'yellow',
      ...generateDefaultBlocks(1, 3, 'nl'),
      arrow1: 'none',
      row2Enabled: 'no',
      row2Title: '',
      row2Count: '3',
      row2Color: 'black',
      ...generateDefaultBlocks(2, 3, 'nl'),
      arrow2: 'none',
      row3Enabled: 'no',
      row3Title: '',
      row3Count: '3',
      row3Color: 'yellow',
      ...generateDefaultBlocks(3, 3, 'nl'),
    },
    'en-GB': {
      title: 'Text blocks',
      subtitle: '',
      row1Count: '3',
      row1Color: 'yellow',
      ...generateDefaultBlocks(1, 3, 'en'),
      arrow1: 'none',
      row2Enabled: 'no',
      row2Title: '',
      row2Count: '3',
      row2Color: 'black',
      ...generateDefaultBlocks(2, 3, 'en'),
      arrow2: 'none',
      row3Enabled: 'no',
      row3Title: '',
      row3Count: '3',
      row3Color: 'yellow',
      ...generateDefaultBlocks(3, 3, 'en'),
    },
  },

  defaults: {
    title: 'Text blocks',
    subtitle: '',
    row1Count: '3',
    row1Color: 'yellow',
    ...generateDefaultBlocks(1, 3, 'en'),
    arrow1: 'none',
    row2Enabled: 'no',
    row2Title: '',
    row2Count: '3',
    row2Color: 'black',
    ...generateDefaultBlocks(2, 3, 'en'),
    arrow2: 'none',
    row3Enabled: 'no',
    row3Title: '',
    row3Count: '3',
    row3Color: 'yellow',
    ...generateDefaultBlocks(3, 3, 'en'),
  },

  renderHtml: (content) => {
    const title = esc(content?.title || '');
    const subtitle =
      typeof content?.subtitle === 'string' && content.subtitle.trim()
        ? `<p class="subtitle">${esc(content.subtitle.trim())}</p>`
        : '';

    function renderArrow(arrowValue) {
      if (!arrowValue || arrowValue === 'none') return '';
      const arrowChar = arrowValue === 'up' ? '↑' : '↓';
      return `<div class="text-blocks-arrow text-blocks-step" aria-hidden="true">${arrowChar}</div>`;
    }

    function renderRow(rowNum, rowTitle, count, color) {
      const blockCount = Math.max(1, Math.min(6, Number(count) || 3));
      const colorClass = color === 'black' ? 'is-black' : 'is-yellow';

      let rowTitleHtml = '';
      if (rowNum > 1 && rowTitle && rowTitle.trim()) {
        rowTitleHtml = `<h3 class="text-blocks-row-title text-blocks-step">${esc(rowTitle.trim())}</h3>`;
      }

      const blocks = [];
      for (let i = 1; i <= blockCount; i++) {
        const blockTitle = content?.[`row${rowNum}Block${i}Title`] || '';
        const blockBody = content?.[`row${rowNum}Block${i}Body`] || '';

        const titleHtml = blockTitle.trim()
          ? `<div class="text-block-title">${esc(blockTitle.trim())}</div>`
          : '';
        const bodyHtml = blockBody.trim()
          ? `<div class="text-block-body">${markdownToSafeHtml(blockBody.trim())}</div>`
          : '';

        blocks.push(`
          <div class="text-block text-blocks-step ${colorClass}">
            ${titleHtml}
            ${bodyHtml}
          </div>
        `);
      }

      return `
        ${rowTitleHtml}
        <div class="text-blocks-row" data-count="${blockCount}">
          ${blocks.join('')}
        </div>
      `;
    }

    // Row 1 is always rendered
    const row1Html = renderRow(
      1,
      '',
      content?.row1Count,
      content?.row1Color
    );

    // Arrow 1 and Row 2
    let arrow1Html = '';
    let row2Html = '';
    if (content?.row2Enabled === 'yes') {
      arrow1Html = renderArrow(content?.arrow1);
      row2Html = renderRow(
        2,
        content?.row2Title,
        content?.row2Count,
        content?.row2Color
      );
    }

    // Arrow 2 and Row 3
    let arrow2Html = '';
    let row3Html = '';
    if (content?.row3Enabled === 'yes') {
      arrow2Html = renderArrow(content?.arrow2);
      row3Html = renderRow(
        3,
        content?.row3Title,
        content?.row3Count,
        content?.row3Color
      );
    }

    // Count actual rows for compact mode styling
    let rowCount = 1;
    if (content?.row2Enabled === 'yes') rowCount++;
    if (content?.row3Enabled === 'yes') rowCount++;

    return `
      <div class="slide slide-text-blocks slide-bg-mist">
        <div class="slide-inner">
          <div class="header">
            <h2 class="title">${title}</h2>
            ${subtitle}
          </div>
          <div class="text-blocks-content" data-rows="${rowCount}">
            ${row1Html}
            ${arrow1Html}
            ${row2Html}
            ${arrow2Html}
            ${row3Html}
          </div>
        </div>
      </div>
    `;
  },
};
