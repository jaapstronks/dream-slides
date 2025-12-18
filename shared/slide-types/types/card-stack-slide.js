import { esc } from '../helpers.js';
import { markdownToSafeHtml } from '../../markdown.js';

export default {
  label: '4 kaarten',
  fields: [
    {
      key: 'title',
      label: 'Titel',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'subtitle',
      label: 'Subtitel',
      type: 'string',
      required: false,
      maxLength: 200,
    },
    {
      key: 'cardCount',
      label: 'Kaarten',
      type: 'enum',
      required: false,
      options: ['1', '2', '3', '4'],
    },
    {
      key: 'card1Label',
      label: 'Kaart 1 label',
      type: 'string',
      required: false,
      maxLength: 40,
    },
    {
      key: 'card1Body',
      label: 'Kaart 1 inhoud (Markdown)',
      type: 'markdown',
      required: false,
      maxLength: 900,
    },
    {
      key: 'card2Label',
      label: 'Kaart 2 label',
      type: 'string',
      required: false,
      maxLength: 40,
    },
    {
      key: 'card2Body',
      label: 'Kaart 2 inhoud (Markdown)',
      type: 'markdown',
      required: false,
      maxLength: 900,
    },
    {
      key: 'card3Label',
      label: 'Kaart 3 label',
      type: 'string',
      required: false,
      maxLength: 40,
    },
    {
      key: 'card3Body',
      label: 'Kaart 3 inhoud (Markdown)',
      type: 'markdown',
      required: false,
      maxLength: 900,
    },
    {
      key: 'card4Label',
      label: 'Kaart 4 label',
      type: 'string',
      required: false,
      maxLength: 40,
    },
    {
      key: 'card4Body',
      label: 'Kaart 4 inhoud (Markdown)',
      type: 'markdown',
      required: false,
      maxLength: 900,
    },
  ],
  defaults: {
    title: 'What we’re building',
    subtitle: 'Four key focus areas',
    cardCount: '4',
    card1Label: 'Insight',
    card1Body: '- First point\n- Second point',
    card2Label: 'Design',
    card2Body: '- First point\n- Second point',
    card3Label: 'Build',
    card3Body: '- First point\n- Second point',
    card4Label: 'Launch',
    card4Body: '- First point\n- Second point',
  },
  renderHtml: (content) => {
    const count = Math.max(1, Math.min(4, Number(content?.cardCount || 4) || 4));
    const subtitle =
      typeof content?.subtitle === 'string' && content.subtitle.trim()
        ? `<p class="subtitle">${esc(content.subtitle.trim())}</p>`
        : '';

    const palette = [
      { bg: '#dbff00', fg: '#0b0b0b' }, // brand yellow/lime
      { bg: '#375c5d', fg: '#ffffff' }, // brand teal
      { bg: '#06090b', fg: '#ffffff' }, // near-black
      { bg: '#084272', fg: '#ffffff' }, // optional deep blue
    ];

    const cards = [];
    for (let i = 1; i <= count; i += 1) {
      const label = String(content?.[`card${i}Label`] || '').trim();
      const bodyRaw = String(content?.[`card${i}Body`] || '').trim();
      const c = palette[(i - 1) % palette.length];
      cards.push(`
          <div class="card-stack-row" role="group" aria-label="${esc(
            label || `Card ${i}`
          )}">
            <div class="card-stack-label" style="--cs-label-bg:${c.bg}; --cs-label-fg:${c.fg}">
              ${esc(label || `Card ${i}`)}
            </div>
            <div class="card-stack-body">
              ${markdownToSafeHtml(bodyRaw)}
            </div>
          </div>
        `);
    }

    return `
        <div class="slide slide-card-stack slide-bg-mist" data-card-count="${count}">
          <div class="slide-inner">
            <div class="header">
              <h2 class="title">${esc(content?.title)}</h2>
              ${subtitle}
            </div>
            <div class="card-stack">
              ${cards.join('')}
            </div>
          </div>
        </div>
      `;
  },
};





