import { esc, pickAltText } from '../helpers.js';

const MAX_CARDS = 12;

function nonEmpty(s) {
  const t = String(s || '').trim();
  return t ? t : '';
}

function clampInt(n, min, max) {
  const v = Number(n);
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, Math.trunc(v)));
}

export default {
  label: 'Team cards',
  fields: [
    {
      key: 'title',
      label: 'Titel (optioneel)',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'subtitle',
      label: 'Subtitel (optioneel)',
      type: 'string',
      required: false,
      maxLength: 220,
    },
    {
      key: 'cardCount',
      label: 'Aantal kaarten',
      type: 'enum',
      required: false,
      options: Array.from({ length: MAX_CARDS }, (_v, i) => String(i + 1)),
    },

    // 1..12 cards: image + name + byline + optional explicit alt (author intent)
    ...Array.from({ length: MAX_CARDS }, (_v, idx) => {
      const i = idx + 1;
      return [
        {
          key: `card${i}Image`,
          label: `Kaart ${i} foto`,
          type: 'image',
          required: false,
        },
        {
          key: `card${i}Alt`,
          label: `Kaart ${i} foto alt-tekst (optioneel)`,
          type: 'string',
          required: false,
          maxLength: 180,
        },
        {
          key: `card${i}Name`,
          label: `Kaart ${i} naam`,
          type: 'string',
          required: false,
          maxLength: 80,
        },
        {
          key: `card${i}Byline`,
          label: `Kaart ${i} byline`,
          type: 'string',
          required: false,
          maxLength: 120,
        },
      ];
    }).flat(),
  ],

  defaults: {
    title: '',
    subtitle: '',
    cardCount: '1',
    card1Image: '',
    card1Name: 'Naam',
    card1Byline: 'Rol / byline',
  },

  renderHtml: (content) => {
    const maxCount = clampInt(content?.cardCount || 1, 1, MAX_CARDS);

    const title = nonEmpty(content?.title);
    const subtitle = nonEmpty(content?.subtitle);
    const hasHeader = !!(title || subtitle);

    const headerHtml =
      title || subtitle
        ? `
          <div class="header">
            ${title ? `<h2 class="title">${esc(title)}</h2>` : ''}
            ${subtitle ? `<p class="subtitle">${esc(subtitle)}</p>` : ''}
          </div>
        `
        : '';

    // Be forgiving: if a deck already contains values beyond cardCount,
    // render them anyway so users don't "lose" cards.
    let maxUsedIdx = 0;
    for (let i = 1; i <= MAX_CARDS; i += 1) {
      const img = nonEmpty(content?.[`card${i}Image`]);
      const name = nonEmpty(content?.[`card${i}Name`]);
      const byline = nonEmpty(content?.[`card${i}Byline`]);
      if (img || name || byline) maxUsedIdx = i;
    }
    const scanCount = Math.max(maxCount, maxUsedIdx || 0);

    const cards = [];
    for (let i = 1; i <= scanCount; i += 1) {
      const img = nonEmpty(content?.[`card${i}Image`]);
      const altExplicit = nonEmpty(content?.[`card${i}Alt`]);
      const name = nonEmpty(content?.[`card${i}Name`]);
      const byline = nonEmpty(content?.[`card${i}Byline`]);
      const isUsed = !!(img || name || byline);
      if (!isUsed) continue;

      const alt = pickAltText({
        explicit: altExplicit || name,
        src: img,
        fallbacks: [byline],
        hardFallback: 'Team member',
      });

      const photoHtml = img
        ? `
          <div class="team-card-photo">
            <img src="${esc(img)}" alt="${esc(alt)}" />
          </div>
        `
        : `
          <div class="team-card-photo is-empty" aria-hidden="true"></div>
        `;

      const nameHtml = name
        ? `<div class="team-card-name">${esc(name)}</div>`
        : '';
      const bylineHtml = byline
        ? `<div class="team-card-byline">${esc(byline)}</div>`
        : '';

      cards.push(`
        <div class="team-card" role="group" aria-label="${esc(
          name || `Team member ${i}`
        )}">
          ${photoHtml}
          ${nameHtml}
          ${bylineHtml}
        </div>
      `);
    }

    const count = cards.length;
    const emptyHtml =
      count === 0
        ? `
          <div class="team-cards-empty" role="note">
            Voeg teamleden toe in de editor.
          </div>
        `
        : '';

    return `
      <div class="slide slide-team-cards slide-bg-mist${
        hasHeader ? ' has-header' : ''
      }" data-card-count="${count}">
        <div class="slide-inner">
          ${headerHtml}
          <div class="team-cards-grid">
            ${cards.join('')}
          </div>
          ${emptyHtml}
        </div>
      </div>
    `;
  },
};


