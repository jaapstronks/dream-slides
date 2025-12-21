import { esc, pickAltText } from '../helpers.js';

export default {
  label: 'Afbeeldingsdia',
  fields: [
    {
      key: 'title',
      label: 'Titel (optioneel)',
      type: 'string',
      required: false,
      maxLength: 80,
    },
    {
      key: 'subtitle',
      label: 'Subtitel (optioneel)',
      type: 'string',
      required: false,
      maxLength: 140,
    },
    {
      key: 'image',
      label: 'Afbeelding',
      type: 'image',
      // Allow creating a new image slide without selecting an image yet.
      // Rendering/export already handle missing images gracefully.
      required: false,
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
      key: 'caption',
      label: 'Bijschrift',
      type: 'string',
      required: false,
      maxLength: 160,
    },
    {
      key: 'layout',
      label: 'Indeling',
      type: 'enum',
      required: false,
      // Note: values are persisted in decks; keep them stable.
      // Labels explain the real behavior (cover/crop vs contain/no-crop).
      options: [
        {
          value: 'full',
          label: 'Standaard (vullend)',
          title: 'Vult het kader en snijdt eventueel een deel af (cover).',
          ariaLabel: 'Standaard (vullend, kan afsnijden)',
        },
        {
          value: 'centered',
          label: 'Volledig (passend)',
          title: 'Toont de hele afbeelding zonder afsnijden (contain).',
          ariaLabel: 'Volledig (passend, geen afsnijden)',
        },
      ],
    },
  ],
  defaults: {
    title: '',
    subtitle: '',
    image: '',
    caption: '',
    layout: 'full',
  },
  renderHtml: (content) => {
    const layout = content?.layout === 'centered' ? 'centered' : 'full';
    const title = content?.title
      ? `<h2 class="img-title">${esc(content.title)}</h2>`
      : '';
    const subtitle = content?.subtitle
      ? `<p class="img-subtitle">${esc(content.subtitle)}</p>`
      : '';
    const heading =
      title || subtitle ? `<div class="img-heading">${title}${subtitle}</div>` : '';
    const altNl = typeof content?.altNl === 'string' ? content.altNl.trim() : '';
    const altEn = typeof content?.altEn === 'string' ? content.altEn.trim() : '';
    const alt = pickAltText({
      explicit: altNl || altEn || content?.alt,
      src: content?.image,
      fallbacks: [content?.caption, content?.title, content?.subtitle],
      hardFallback: 'Image',
    });
    const img = content?.image
      ? `<img class="image" src="${esc(content.image)}" alt="${esc(alt)}" />`
      : `<div class="image-placeholder" aria-hidden="true">
          <div class="image-placeholder-inner">
            <svg class="image-placeholder-icon" viewBox="0 0 24 24" role="presentation" focusable="false" aria-hidden="true">
              <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5V5h14v14Zm-3-4-2.5-3.2a1 1 0 0 0-1.6 0L10 14l-.9-1.2a1 1 0 0 0-1.6 0L6 15.2V18h13v-3Zm-8.5-6.5A1.5 1.5 0 1 0 9 7a1.5 1.5 0 0 0-1.5 1.5Z"></path>
            </svg>
            <div class="image-placeholder-text">Afbeelding</div>
          </div>
        </div>`;
    const caption = content?.caption
      ? `<figcaption class="caption">${esc(content.caption)}</figcaption>`
      : '';
    return `
        <div class="slide slide-image slide-image-${layout}${
      heading ? ' has-heading' : ''
    }">
          <div class="slide-inner">
            ${heading}
            <div class="media">
              <figure class="frame">
                ${img}
                ${caption}
              </figure>
            </div>
          </div>
        </div>
      `;
  },
};




