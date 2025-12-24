import { esc, pickAltText } from '../helpers.js';

const MAX_LOGOS = 12;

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
  label: 'Logo wall',
  fields: [
    {
      key: 'title',
      label: 'Title (optional)',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'subtitle',
      label: 'Subtitle (optional)',
      type: 'string',
      required: false,
      maxLength: 220,
    },
    {
      key: 'logoCount',
      label: 'Number of logos',
      type: 'enum',
      required: false,
      options: Array.from({ length: MAX_LOGOS }, (_v, i) => String(i + 1)),
    },

    // 1..12 logos: image + (optional) name + optional explicit alt (author intent)
    ...Array.from({ length: MAX_LOGOS }, (_v, idx) => {
      const i = idx + 1;
      return [
        {
          key: `logo${i}Image`,
          label: `Logo ${i} image`,
          type: 'image',
          required: false,
        },
        {
          key: `logo${i}Name`,
          label: `Logo ${i} name (optional)`,
          type: 'string',
          required: false,
          maxLength: 80,
        },
        {
          key: `logo${i}Alt`,
          label: `Logo ${i} alt text (optional)`,
          type: 'string',
          required: false,
          maxLength: 180,
        },
      ];
    }).flat(),
  ],

  defaults: {
    title: '',
    subtitle: '',
    logoCount: '1',
    logo1Image: '',
    logo1Name: 'Logo',
  },

  renderHtml: (content) => {
    const maxCount = clampInt(content?.logoCount || 1, 1, MAX_LOGOS);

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

    // Be forgiving: if content contains values beyond logoCount, render them anyway.
    let maxUsedIdx = 0;
    for (let i = 1; i <= MAX_LOGOS; i += 1) {
      const img = nonEmpty(content?.[`logo${i}Image`]);
      const name = nonEmpty(content?.[`logo${i}Name`]);
      if (img || name) maxUsedIdx = i;
    }
    const scanCount = Math.max(maxCount, maxUsedIdx || 0);

    const items = [];
    for (let i = 1; i <= scanCount; i += 1) {
      const img = nonEmpty(content?.[`logo${i}Image`]);
      const name = nonEmpty(content?.[`logo${i}Name`]);
      const altExplicit = nonEmpty(content?.[`logo${i}Alt`]);
      const isUsed = !!(img || name);
      if (!isUsed) continue;

      const alt = pickAltText({
        explicit: altExplicit || name,
        src: img,
        fallbacks: [],
        hardFallback: 'Logo',
      });

      const imgHtml = img
        ? `<img class="logo-wall-img" src="${esc(img)}" alt="${esc(alt)}" />`
        : `<div class="logo-wall-placeholder" aria-hidden="true">Logo</div>`;

      items.push(`
        <div class="logo-wall-item" role="group" aria-label="${esc(
          name || `Logo ${i}`
        )}">
          <div class="logo-wall-frame">
            ${imgHtml}
          </div>
        </div>
      `);
    }

    const count = items.length;
    const emptyHtml =
      count === 0
        ? `
          <div class="logo-wall-empty" role="note">
            Voeg logo’s toe in de editor.
          </div>
        `
        : '';

    return `
      <div class="slide slide-logo-wall slide-bg-mist${
        hasHeader ? ' has-header' : ''
      }" data-logo-count="${count}">
        <div class="slide-inner">
          ${headerHtml}
          <div class="logo-wall-grid">
            ${items.join('')}
          </div>
          ${emptyHtml}
        </div>
      </div>
    `;
  },
};






