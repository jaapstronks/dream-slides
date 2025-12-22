import { esc } from '../helpers.js';
import { phosphorIconUrl } from '../../phosphor-icons.js';
import { markdownToSafeHtml } from '../../markdown.js';

export default {
  label: 'Iconen kaarten',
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
      options: ['1', '2', '3', '4', '5', '6'],
    },

    // 1..6 cards: icon + title + body
    ...Array.from({ length: 6 }, (_, idx) => {
      const i = idx + 1;
      return [
        {
          key: `card${i}Icon`,
          label: `Kaart ${i} pictogram`,
          type: 'string',
          required: false,
          maxLength: 40,
        },
        {
          key: `card${i}Title`,
          label: `Kaart ${i} titel`,
          type: 'string',
          required: false,
          maxLength: 80,
        },
        {
          key: `card${i}Body`,
          label: `Kaart ${i} tekst`,
          type: 'markdown',
          required: false,
          maxLength: 700,
        },
      ];
    }).flat(),
  ],
  defaults: {
    title: 'Nieuwe titel',
    subtitle: 'Optionele ondertitel',
    cardCount: '6',
    card1Icon: 'lightbulb',
    card1Title: 'Inzicht',
    card1Body: 'Korte uitleg.',
    card2Icon: 'target',
    card2Title: 'Focus',
    card2Body: 'Korte uitleg.',
    card3Icon: 'users',
    card3Title: 'Samen',
    card3Body: 'Korte uitleg.',
    card4Icon: 'gear',
    card4Title: 'Proces',
    card4Body: 'Korte uitleg.',
    card5Icon: 'trend-up',
    card5Title: 'Groei',
    card5Body: 'Korte uitleg.',
    card6Icon: 'shield-check',
    card6Title: 'Kwaliteit',
    card6Body: 'Korte uitleg.',
  },
  renderHtml: (content) => {
    const count = Math.max(1, Math.min(6, Number(content?.cardCount || 6) || 6));

    const subtitle =
      typeof content?.subtitle === 'string' && content.subtitle.trim()
        ? `<p class="subtitle">${esc(content.subtitle.trim())}</p>`
        : '';

    const cards = [];
    for (let i = 1; i <= 6; i += 1) {
      const isEmpty = i > count;
      const iconName = String(content?.[`card${i}Icon`] || '').trim();
      const iconSrc = phosphorIconUrl(iconName);
      const title = String(content?.[`card${i}Title`] || '').trim();
      const bodyRaw = String(content?.[`card${i}Body`] || '').trim();

      const iconHtml = iconSrc
        ? `<img class="icon-card-icon-img" src="${esc(iconSrc)}" alt="" />`
        : `<div class="icon-card-icon-fallback" aria-hidden="true"></div>`;

      cards.push(`
          <div class="icon-card${isEmpty ? ' is-empty' : ''}" role="group" ${
        isEmpty ? 'aria-hidden="true"' : ''
      }>
            <div class="icon-card-icon">
              ${iconHtml}
            </div>
            <div class="icon-card-body">
              <h3 class="icon-card-title">${esc(title || 'Titel')}</h3>
              <div class="icon-card-text">
                ${markdownToSafeHtml(bodyRaw)}
              </div>
            </div>
          </div>
        `);
    }

    return `
        <div class="slide slide-icon-card-grid">
          <div class="slide-inner">
            <div class="header">
              <h2 class="title">${esc(content?.title)}</h2>
              ${subtitle}
            </div>
            <div class="icon-card-grid" data-card-count="${count}">
              ${cards.join('')}
            </div>
          </div>
        </div>
      `;
  },
};










