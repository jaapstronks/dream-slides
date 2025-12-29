import { bgClass, esc, TITLE_BG_PRESETS } from '../helpers.js';

export default {
  themeId: 'ciiic',
  label: 'CIIIC title slide',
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
      label: 'Subtitle',
      type: 'string',
      required: false,
      maxLength: 160,
    },
    {
      key: 'bgImage',
      label: 'Background image',
      type: 'image',
      required: false,
      presetSource: 'backgrounds',
    },
    {
      key: 'bgAlt',
      label: 'Background image alt text (optional)',
      type: 'string',
      required: false,
      maxLength: 180,
    },
    {
      key: 'background',
      label: 'Background',
      type: 'enum',
      required: false,
      // CIIIC title slide supports either a solid brand bar ("lime") or a transparent overlay variant.
      options: ['lime', 'transparent'],
    },
  ],
  defaultsByLang: {
    nl: {
      title: 'Nieuwe titel',
      subtitle: '',
      // Intentionally omit `bgImage` key: old CIIIC decks relied on a deterministic legacy background.
      bgAlt: '',
      background: 'lime',
    },
    'en-GB': {
      title: 'New title',
      subtitle: '',
      // Intentionally omit `bgImage` key: old CIIIC decks relied on a deterministic legacy background.
      bgAlt: '',
      background: 'lime',
    },
  },
  // Back-compat fallback
  defaults: {
    title: 'New title',
    subtitle: '',
    // Intentionally omit `bgImage` key: old CIIIC decks relied on a deterministic legacy background.
    bgAlt: '',
    background: 'lime',
  },
  renderHtml: (content, slide, ctx) => {
    const isTransparent = content?.background === 'transparent';
    const bg = isTransparent ? '' : bgClass(content?.background);
    const hasBgImageKey =
      !!content &&
      typeof content === 'object' &&
      Object.prototype.hasOwnProperty.call(content, 'bgImage');
    const bgImage =
      typeof content?.bgImage === 'string' ? content.bgImage.trim() : '';
    // Back-compat: old decks never stored bgImage, but relied on a hardcoded background.
    // Use a deterministic default image ONLY when the key is missing.
    const legacyBg = hasBgImageKey ? bgImage : TITLE_BG_PRESETS[0];
    const bgAlt =
      typeof content?.bgAlt === 'string' ? content.bgAlt.trim() : '';
    const bgImgHtml = legacyBg
      ? bgAlt
        ? `<img class="slide-bg" src="${esc(legacyBg)}" alt="${esc(bgAlt)}" />`
        : `<img class="slide-bg" src="${esc(
            legacyBg
          )}" alt="" aria-hidden="true" />`
      : '';
    const subtitle = content?.subtitle
      ? `<p class="subtitle">${esc(content.subtitle)}</p>`
      : '';
    const theme =
      ctx?.theme && typeof ctx.theme === 'object' ? ctx.theme : null;
    const logoSrc = String(theme?.assets?.logo || '/assets/images/logo.svg');
    const logoAlt = String(theme?.assets?.logoAlt || 'Logo');
    const aria = logoAlt || 'Logo';
    return `
        <div class="slide slide-title ${bg}${
      isTransparent ? ' is-transparent' : ''
    }">
          <div class="slide-inner">
            ${bgImgHtml}
            <header class="title-bar">
              <div class="title-text">
                <h1 class="title">${esc(content?.title)}</h1>
                ${subtitle}
              </div>
              <div class="title-logo" aria-label="${esc(aria)}">
                <span class="logo-mark" aria-hidden="true"></span>
                <img class="logo-img" src="${esc(logoSrc)}" alt="${esc(logoAlt)}" />
              </div>
            </header>
          </div>
        </div>
      `;
  },
};








