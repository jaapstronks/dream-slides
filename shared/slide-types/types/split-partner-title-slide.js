import { esc, pickAltText } from '../helpers.js';

export default {
  label: 'Partner split',
  fields: [
    {
      key: 'logos',
      label: "Partnerlogo's (1–5)",
      type: 'images',
      required: true,
      maxItems: 5,
      presetSource: 'partnerlogos',
    },
    {
      key: 'bgImage',
      label: 'Achtergrondafbeelding (rechts)',
      type: 'image',
      required: false,
      presetSource: 'backgrounds',
    },
    {
      key: 'label',
      label: 'Label',
      type: 'string',
      required: false,
      maxLength: 40,
    },
    {
      key: 'title',
      label: 'Titel',
      type: 'string',
      required: true,
      maxLength: 140,
    },
    {
      key: 'subtitle',
      label: 'Subtitel',
      type: 'string',
      required: false,
      maxLength: 200,
    },
  ],
  defaults: {
    logos: ['/assets/images/partnerlogos/cif.svg', '/assets/images/partnerlogos/tno.svg'],
    bgImage: '/assets/images/backgrounds/backgroundpic-1.jpg',
    label: 'PARTNER',
    title: 'Slide-titel',
    subtitle: 'Optionele ondertitel',
  },
  renderHtml: (content) => {
    const logos = Array.isArray(content?.logos) ? content.logos : [];
    const logosHtml = logos
      .filter((u) => typeof u === 'string' && u.trim())
      .slice(0, 5)
      .map(
        (u) =>
          `<img class="partner-logo" src="${esc(u)}" alt="${esc(
            pickAltText({
              src: u,
              hardFallback: 'Partner logo',
            })
          )}" />`
      )
      .join('');

    const bg =
      typeof content?.bgImage === 'string' && content.bgImage.trim()
        ? content.bgImage.trim()
        : '/assets/images/backgrounds/backgroundpic-1.jpg';
    const label = content?.label ? `<div class="badge">${esc(content.label)}</div>` : '';
    const subtitle = content?.subtitle
      ? `<p class="subtitle">${esc(content.subtitle)}</p>`
      : '';

    return `
        <div class="slide slide-partner-split">
          <div class="slide-inner">
            <div class="split-50">
              <div class="left">
                <div class="logo-stack">${logosHtml}</div>
              </div>
              <div class="right">
                <img class="bg" src="${esc(bg)}" alt="" aria-hidden="true" />
                <div class="overlay" aria-hidden="true"></div>
                <div class="text">
                  ${label}
                  <h2 class="title">${esc(content?.title)}</h2>
                  ${subtitle}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
  },
};










