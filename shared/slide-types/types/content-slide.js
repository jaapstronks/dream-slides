import { bgClass, esc } from '../helpers.js';
import { markdownToSafeHtml } from '../../markdown.js';

export default {
  label: 'Content slide',
  fields: [
    {
      key: 'title',
      label: 'Title',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'layout',
      label: 'Layout',
      type: 'enum',
      required: false,
      options: ['two-column', 'one-column'],
    },
    {
      key: 'body',
      label: 'Body (Markdown)',
      type: 'markdown',
      required: true,
      maxLength: 3000,
    },
    {
      key: 'background',
      label: 'Background',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
  ],
  defaultsByLang: {
    nl: {
      title: 'Nieuwe slide',
      // Default to a simple, readable layout. The AI wizard (and users) can opt into
      // two-column for dense content.
      layout: 'one-column',
      body: '- Eerste punt\n- Tweede punt',
      background: 'lime',
    },
    'en-GB': {
      title: 'New slide',
      // Default to a simple, readable layout. The AI wizard (and users) can opt into
      // two-column for dense content.
      layout: 'one-column',
      body: '- First point\n- Second point',
      background: 'lime',
    },
  },
  // Back-compat fallback
  defaults: {
    title: 'New slide',
    // Default to a simple, readable layout. The AI wizard (and users) can opt into
    // two-column for dense content.
    layout: 'one-column',
    body: '- First point\n- Second point',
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








