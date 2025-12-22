import { bgClass, esc } from '../helpers.js';
import { markdownToSafeHtml } from '../../markdown.js';

export default {
  label: 'Inhouddia',
  fields: [
    {
      key: 'title',
      label: 'Titel',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'layout',
      label: 'Indeling',
      type: 'enum',
      required: false,
      options: ['two-column', 'one-column'],
    },
    {
      key: 'body',
      label: 'Tekst (Markdown)',
      type: 'markdown',
      required: true,
      maxLength: 3000,
    },
    {
      key: 'background',
      label: 'Achtergrond',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
  ],
  defaults: {
    title: 'Nieuwe slide',
    // Default to a simple, readable layout. The AI wizard (and users) can opt into
    // two-column for dense content.
    layout: 'one-column',
    body: '- Eerste punt\n- Tweede punt',
    background: 'lime',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const layout =
      content?.layout === 'one-column' ? 'is-one-col' : 'is-two-col';
    return `
        <div class="slide slide-content ${layout} ${bg}">
          <div class="slide-inner">
            <h2 class="heading">${esc(content?.title)}</h2>
            <div class="body">${markdownToSafeHtml(content?.body || '')}</div>
          </div>
        </div>
      `;
  },
};








