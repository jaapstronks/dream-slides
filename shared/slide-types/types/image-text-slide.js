import { bgClass, esc, pickAltText } from '../helpers.js';
import { markdownToSafeHtml } from '../../markdown.js';

export default {
  label: 'Img + tekst',
  fields: [
    {
      key: 'image',
      label: 'Afbeelding',
      type: 'image',
      // Allow creating a new image+text slide without selecting an image yet.
      // Rendering/export already handle missing images gracefully.
      required: false,
    },
    {
      key: 'caption',
      label: 'Bijschrift (optioneel)',
      type: 'string',
      required: false,
      maxLength: 160,
    },
    {
      key: 'altNl',
      label: 'Alt-tekst (NL, optioneel)',
      type: 'string',
      required: false,
      maxLength: 180,
    },
    {
      key: 'altEn',
      label: 'Alt text (EN, optional)',
      type: 'string',
      required: false,
      maxLength: 180,
    },
    {
      key: 'imageSide',
      label: 'Afbeelding-positie',
      type: 'enum',
      required: false,
      options: ['left', 'right'],
    },
    {
      key: 'imageFit',
      label: 'Afbeelding passend',
      type: 'enum',
      required: false,
      options: ['cover', 'contain'],
    },
    {
      key: 'title',
      label: 'Titel',
      type: 'string',
      required: true,
      maxLength: 120,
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
  defaultsByLang: {
    nl: {
      image: '',
      caption: '',
      imageSide: 'left',
      imageFit: 'cover',
      title: 'Nieuwe slide (split)',
      body: '- Punt één\n- Punt twee',
      background: 'lime',
    },
    'en-GB': {
      image: '',
      caption: '',
      imageSide: 'left',
      imageFit: 'cover',
      title: 'New split slide',
      body: '- Point one\n- Point two',
      background: 'lime',
    },
  },
  // Back-compat fallback
  defaults: {
    image: '',
    caption: '',
    imageSide: 'left',
    imageFit: 'cover',
    title: 'Nieuwe slide (split)',
    body: '- Punt één\n- Punt twee',
    background: 'lime',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const side =
      content?.imageSide === 'right'
        ? 'is-right'
        : 'is-left';
    const fit =
      content?.imageFit === 'contain'
        ? 'is-image-contain'
        : 'is-image-cover';
    const altNl =
      typeof content?.altNl === 'string'
        ? content.altNl.trim()
        : '';
    const altEn =
      typeof content?.altEn === 'string'
        ? content.altEn.trim()
        : '';
    const caption = content?.caption
      ? `<figcaption class="caption">${esc(
          content.caption
        )}</figcaption>`
      : '';
    const alt = pickAltText({
      explicit: altNl || altEn || content?.alt,
      src: content?.image,
      fallbacks: [content?.caption, content?.title],
      hardFallback: 'Image',
    });
    const img = content?.image
      ? `<img src="${esc(content.image)}" alt="${esc(
          alt
        )}" />`
      : `<div class="image-placeholder" aria-hidden="true">
          <div class="image-placeholder-inner">
            <svg class="image-placeholder-icon" viewBox="0 0 24 24" role="presentation" focusable="false" aria-hidden="true">
              <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5V5h14v14Zm-3-4-2.5-3.2a1 1 0 0 0-1.6 0L10 14l-.9-1.2a1 1 0 0 0-1.6 0L6 15.2V18h13v-3Zm-8.5-6.5A1.5 1.5 0 1 0 9 7a1.5 1.5 0 0 0-1.5 1.5Z"></path>
            </svg>
            <div class="image-placeholder-text">Afbeelding</div>
          </div>
        </div>`;
    return `
        <div class="slide slide-image-text ${bg} ${fit}">
          <div class="slide-inner">
            <div class="split ${side}">
              <div class="media">
                <figure class="frame">
                  ${img}
                  ${caption}
                </figure>
              </div>
              <div class="copy">
                <h2 class="heading">${esc(
                  content?.title
                )}</h2>
                <div class="body">${markdownToSafeHtml(
                  content?.body || ''
                )}</div>
              </div>
            </div>
          </div>
        </div>
      `;
  },
};
