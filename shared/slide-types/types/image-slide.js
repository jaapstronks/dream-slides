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
      options: ['full', 'centered'],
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
      : '';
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




