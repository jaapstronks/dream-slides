import { esc } from '../helpers.js';
import { markdownToSafeHtml } from '../../markdown.js';

function hexToRgb(hex) {
  const s = String(hex || '').trim();
  const m = s.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function relLuminance({ r, g, b }) {
  const toLin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const R = toLin(r);
  const G = toLin(g);
  const B = toLin(b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function pickTextColorForBg(bgHex, { light = '#ffffff', dark = '#212121' } = {}) {
  const rgb = hexToRgb(bgHex);
  if (!rgb) return dark;
  // Midpoint-ish threshold: works well for saturated blues and dark greys.
  const lum = relLuminance(rgb);
  return lum < 0.5 ? light : dark;
}

function themeCardStackPalette(theme) {
  const slideColors = theme?.slides?.['card-stack-slide']?.colors;
  if (Array.isArray(slideColors) && slideColors.filter(Boolean).length)
    return slideColors.map((c) => String(c).trim()).filter(Boolean);
  const brand = theme?.brandColors;
  if (Array.isArray(brand) && brand.filter(Boolean).length)
    return brand.map((c) => String(c).trim()).filter(Boolean);
  return ['#dbff00', '#375c5d', '#06090b', '#084272'];
}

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
  renderHtml: (content, slide, ctx) => {
    const theme =
      ctx?.theme && typeof ctx.theme === 'object'
        ? ctx.theme
        : null;
    const count = Math.max(1, Math.min(4, Number(content?.cardCount || 4) || 4));
    const subtitle =
      typeof content?.subtitle === 'string' && content.subtitle.trim()
        ? `<p class="subtitle">${esc(content.subtitle.trim())}</p>`
        : '';

    const palette = themeCardStackPalette(theme);
    const lightText = String(theme?.textColorLight || '#ffffff');
    const darkText = String(theme?.textColorDark || '#212121');

    const cards = [];
    for (let i = 1; i <= count; i += 1) {
      const label = String(content?.[`card${i}Label`] || '').trim();
      const bodyRaw = String(content?.[`card${i}Body`] || '').trim();
      const bg = palette[(i - 1) % palette.length] || '#dbff00';
      const fg = pickTextColorForBg(bg, { light: lightText, dark: darkText });
      cards.push(`
          <div class="card-stack-row" role="group" aria-label="${esc(
            label || `Card ${i}`
          )}">
            <div class="card-stack-label" style="--cs-label-bg:${esc(bg)}; --cs-label-fg:${esc(fg)}">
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






