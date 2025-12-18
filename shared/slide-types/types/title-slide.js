import { bgClass, esc, TITLE_BG_PRESETS } from '../helpers.js';

export default {
  label: 'Titeldia',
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
      maxLength: 160,
    },
    {
      key: 'bgImage',
      label: 'Achtergrondafbeelding',
      type: 'image',
      required: false,
      presetSource: 'backgrounds',
    },
    {
      key: 'background',
      label: 'Achtergrond',
      type: 'enum',
      required: false,
      // Title slide supports either a solid brand bar ("lime") or a transparent overlay variant.
      options: ['lime', 'transparent'],
    },
  ],
  defaults: {
    title: 'Nieuwe titel',
    subtitle: '',
    bgImage: '',
    background: 'lime',
  },
  renderHtml: (content) => {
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
    const bgImgHtml = legacyBg
      ? `<img class="slide-bg" src="${esc(
          legacyBg
        )}" alt="" aria-hidden="true" />`
      : '';
    const subtitle = content?.subtitle
      ? `<p class="subtitle">${esc(content.subtitle)}</p>`
      : '';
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
              <div class="title-logo" aria-label="CIIIC">
                <span class="logo-mark" aria-hidden="true"></span>
                <img class="logo-img" src="/assets/images/logo.svg" alt="CIIIC" />
              </div>
            </header>
          </div>
        </div>
      `;
  },
};





