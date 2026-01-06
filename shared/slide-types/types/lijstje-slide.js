import { bgClass, esc } from '../helpers.js';

export default {
  label: 'List',
  fields: [
    {
      key: 'title',
      label: 'Title',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'subtitle',
      label: 'Subtitle (optional)',
      type: 'string',
      required: false,
      maxLength: 160,
    },
    {
      key: 'variant',
      label: 'Style',
      type: 'enum',
      required: false,
      options: [
        { value: 'bullets', label: 'Bullets' },
        { value: 'numbers', label: 'Numbers' },
      ],
    },
    {
      key: 'layout',
      label: 'Layout',
      type: 'enum',
      required: false,
      options: ['one-column', 'two-column'],
    },
    {
      key: 'background',
      label: 'Background',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
    {
      key: 'items',
      label: 'Items',
      type: 'items',
      required: true,
      minItems: 2,
      maxItems: 8,
      itemDefaults: { title: '', text: '' },
      itemFields: [
        {
          key: 'title',
          label: 'Title',
          type: 'string',
          required: true,
          maxLength: 80,
        },
        {
          key: 'text',
          label: 'Text (single line)',
          type: 'string',
          required: true,
          maxLength: 120,
        },
      ],
    },
  ],
  defaultsByLang: {
    nl: {
      title: 'Lijstje',
      subtitle: '',
      variant: 'bullets',
      layout: 'one-column',
      items: [
        {
          title: 'Eerste punt',
          text: 'Korte toelichting op één regel',
        },
        {
          title: 'Tweede punt',
          text: 'Nog een korte toelichting',
        },
        { title: 'Derde punt', text: 'Hou dit compact' },
      ],
      background: 'lime',
    },
    'en-GB': {
      title: 'List',
      subtitle: '',
      variant: 'bullets',
      layout: 'one-column',
      items: [
        {
          title: 'First point',
          text: 'Short explanation in one line',
        },
        {
          title: 'Second point',
          text: 'Another short explanation',
        },
        { title: 'Third point', text: 'Keep this compact' },
      ],
      background: 'lime',
    },
  },
  // Back-compat fallback
  defaults: {
    title: 'List',
    subtitle: '',
    variant: 'bullets',
    layout: 'one-column',
    items: [
      {
        title: 'First point',
        text: 'Short explanation in one line',
      },
      {
        title: 'Second point',
        text: 'Another short explanation',
      },
      { title: 'Third point', text: 'Keep this compact' },
    ],
    background: 'lime',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const variant =
      content?.variant === 'numbers'
        ? 'is-numbers'
        : 'is-bullets';
    const layout =
      content?.layout === 'two-column'
        ? 'is-two-col'
        : 'is-one-col';
    const subtitle =
      typeof content?.subtitle === 'string' &&
      content.subtitle.trim()
        ? `<p class="subtitle">${esc(
            content.subtitle.trim()
          )}</p>`
        : '';
    const items = Array.isArray(content?.items)
      ? content.items
      : [];

    const renderItem = (it, idx) => {
      const t =
        typeof it?.title === 'string'
          ? it.title.trim()
          : '';
      // Force single-line text (also enforced visually via CSS).
      const x =
        typeof it?.text === 'string'
          ? it.text.replace(/\s*\n+\s*/g, ' ').trim()
          : '';
      const marker =
        variant === 'is-numbers'
          ? `<div class="marker" aria-hidden="true">${idx + 1}</div>`
          : `<div class="marker" aria-hidden="true"></div>`;
      return `
        <div class="lijst-item" role="listitem">
          ${marker}
          <div class="lijst-item-body">
            <div class="item-title">${esc(t)}</div>
            <div class="item-text">${esc(x)}</div>
          </div>
        </div>
      `;
    };

    // Two-column: fill left column first, then right column
    const isTwoCol = layout === 'is-two-col';
    let listContent;
    if (isTwoCol && items.length > 1) {
      const midpoint = Math.ceil(items.length / 2);
      const leftItems = items.slice(0, midpoint);
      const rightItems = items.slice(midpoint);
      const leftHtml = leftItems.map((it, i) => renderItem(it, i)).join('');
      const rightHtml = rightItems.map((it, i) => renderItem(it, midpoint + i)).join('');
      listContent = `
        <div class="lijst-col">${leftHtml}</div>
        <div class="lijst-col">${rightHtml}</div>
      `;
    } else {
      listContent = items.map((it, idx) => renderItem(it, idx)).join('');
    }

    return `
      <div class="slide slide-lijstje ${variant} ${layout} ${bg}">
        <div class="slide-inner">
          <h2 class="heading">${esc(content?.title)}</h2>
          ${subtitle}
          <div class="lijst" role="list">
            ${listContent}
          </div>
        </div>
      </div>
    `;
  },
};
