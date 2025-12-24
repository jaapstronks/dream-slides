import {
  esc,
  objectPositionStyleAttrFromFocus,
  pickAltText,
} from '../helpers.js';

export default {
  label: 'Image slide',
  fields: [
    {
      key: 'title',
      label: 'Title (optional)',
      type: 'string',
      required: false,
      maxLength: 80,
    },
    {
      key: 'subtitle',
      label: 'Subtitle (optional)',
      type: 'string',
      required: false,
      maxLength: 140,
    },
    {
      key: 'image',
      label: 'Image',
      type: 'image',
      // Allow creating a new image slide without selecting an image yet.
      // Rendering/export already handle missing images gracefully.
      required: false,
    },
    {
      key: 'alt',
      label: 'Alt text (optional)',
      type: 'string',
      required: false,
      maxLength: 180,
    },
    {
      key: 'imageRole',
      label: 'Image role',
      type: 'enum',
      required: false,
      options: [
        {
          value: 'content',
          label: 'Meaningful (needs alt text)',
          title: 'This image conveys information and should have alt text.',
          ariaLabel: 'Meaningful image',
        },
        {
          value: 'decorative',
          label: 'Decorative (no alt)',
          title: 'This image is decorative; it will be hidden from screen readers.',
          ariaLabel: 'Decorative image',
        },
      ],
    },
    {
      key: 'caption',
      label: 'Caption',
      type: 'string',
      required: false,
      maxLength: 160,
    },
    {
      key: 'focusX',
      label: 'Focus X (optional)',
      type: 'number',
      required: false,
      min: 0,
      max: 100,
      step: 1,
      helpText:
        'Only used in cropped layouts. 0 = left, 50 = center, 100 = right.',
    },
    {
      key: 'focusY',
      label: 'Focus Y (optional)',
      type: 'number',
      required: false,
      min: 0,
      max: 100,
      step: 1,
      helpText:
        'Only used in cropped layouts. 0 = top, 50 = center, 100 = bottom.',
    },
    {
      key: 'layout',
      label: 'Layout',
      type: 'enum',
      required: false,
      // Note: values are persisted in decks; keep them stable.
      // Labels explain the real behavior (cover/crop vs contain/no-crop).
      options: [
        {
          value: 'full',
          label: 'Fill (cropped)',
          title: 'Fills the frame and may crop the image (cover).',
          ariaLabel: 'Fill (cropped)',
        },
        {
          value: 'bleed',
          label: 'Full-bleed (cropped)',
          title:
            'Fills the entire slide edge-to-edge and may crop the image (cover).',
          ariaLabel: 'Full-bleed (cropped)',
        },
        {
          value: 'centered',
          label: 'Fit (no crop)',
          title: 'Shows the full image without cropping (contain).',
          ariaLabel: 'Fit (no crop)',
        },
      ],
    },
  ],
  defaults: {
    title: '',
    subtitle: '',
    image: '',
    alt: '',
    imageRole: 'content',
    caption: '',
    focusX: '',
    focusY: '',
    layout: 'full',
  },
  renderHtml: (content) => {
    const layout =
      content?.layout === 'centered'
        ? 'centered'
        : content?.layout === 'bleed'
          ? 'bleed'
          : 'full';
    const title = content?.title
      ? `<h2 class="img-title">${esc(content.title)}</h2>`
      : '';
    const subtitle = content?.subtitle
      ? `<p class="img-subtitle">${esc(content.subtitle)}</p>`
      : '';
    const heading =
      title || subtitle ? `<div class="img-heading">${title}${subtitle}</div>` : '';
    const overlayHeading = layout === 'bleed' ? heading : '';
    const topHeading = layout === 'bleed' ? '' : heading;
    const imageRole =
      content?.imageRole === 'decorative' ? 'decorative' : 'content';
    const altNl =
      typeof content?.altNl === 'string' ? content.altNl.trim() : '';
    const altEn =
      typeof content?.altEn === 'string' ? content.altEn.trim() : '';
    const altExplicit =
      typeof content?.alt === 'string' ? content.alt.trim() : '';
    const alt =
      imageRole === 'decorative'
        ? ''
        : pickAltText({
            explicit: altExplicit || altNl || altEn,
            src: content?.image,
            fallbacks: [content?.caption, content?.title, content?.subtitle],
            hardFallback: 'Image',
          });
    const img = content?.image
      ? (() => {
          // For cover layouts this controls the crop focus; for contain layout this controls alignment.
          const focusStyle = objectPositionStyleAttrFromFocus(content);
          const ariaDecorative =
            imageRole === 'decorative' ? ' aria-hidden="true"' : '';
          return `<img class="image" src="${esc(content.image)}" alt="${esc(
            alt
          )}"${ariaDecorative}${focusStyle} />`;
        })()
      : `<div class="image-placeholder" aria-hidden="true">
          <div class="image-placeholder-inner">
            <svg class="image-placeholder-icon" viewBox="0 0 24 24" role="presentation" focusable="false" aria-hidden="true">
              <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5V5h14v14Zm-3-4-2.5-3.2a1 1 0 0 0-1.6 0L10 14l-.9-1.2a1 1 0 0 0-1.6 0L6 15.2V18h13v-3Zm-8.5-6.5A1.5 1.5 0 1 0 9 7a1.5 1.5 0 0 0-1.5 1.5Z"></path>
            </svg>
            <div class="image-placeholder-text">Image</div>
          </div>
        </div>`;
    const caption = content?.caption
      ? `<figcaption class="caption">${esc(content.caption)}</figcaption>`
      : '';
    return `
        <div class="slide slide-image slide-image-${layout}${
      topHeading ? ' has-heading' : ''
    }">
          <div class="slide-inner">
            ${topHeading}
            <div class="media">
              <figure class="frame">
                ${img}
                ${overlayHeading}
                ${caption}
              </figure>
            </div>
          </div>
        </div>
      `;
  },
};




