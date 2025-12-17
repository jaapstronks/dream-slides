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
  defaults: {
    image: '',
    caption: '',
    imageSide: 'left',
    imageFit: 'cover',
    title: 'New split slide',
    body: '- Point one\n- Point two',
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
      : '';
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
