import { bgClass, esc } from '../helpers.js';

function safeSubtitleHtml(subtitle) {
  const t = typeof subtitle === 'string' ? subtitle.trim() : '';
  if (!t) return '';
  return `<p class="subtitle">${esc(t)}</p>`;
}

function safeItemsArr(items) {
  return Array.isArray(items) ? items : [];
}

function itemHtml(it, idx) {
  // Back-compat: older versions used { label, body }.
  const timeRaw =
    typeof it?.time === 'string'
      ? it.time
      : typeof it?.label === 'string'
      ? it.label
      : '';
  const time = String(timeRaw || '').trim();
  const title = typeof it?.title === 'string' ? it.title.trim() : '';
  // Keep as plain text (not markdown) to avoid editor/body warnings and keep it compact.
  const textRaw =
    typeof it?.text === 'string'
      ? it.text
      : typeof it?.body === 'string'
      ? it.body
      : '';
  const text = String(textRaw || '')
    .replace(/\s*\n+\s*/g, ' ')
    .trim();

  const isTop = idx % 2 === 0;
  const tone = idx % 2 === 0 ? 'accent' : 'lime';

  return `
    <div class="timeline-item ${
      isTop ? 'is-top' : 'is-bottom'
    }" role="listitem" data-tone="${esc(tone)}">
      <div class="timeline-dot" aria-hidden="true"></div>
      <div class="timeline-connector" aria-hidden="true"></div>
      <div class="timeline-card">
        ${
          time
            ? `<div class="timeline-time">${esc(time)}</div>`
            : ''
        }
        <div class="timeline-title">${esc(title)}</div>
        ${
          text
            ? `<div class="timeline-text">${esc(text)}</div>`
            : ''
        }
      </div>
    </div>
  `;
}

export default {
  label: 'Roadmap',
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
      label: 'Subtitel (optioneel)',
      type: 'string',
      required: false,
      maxLength: 200,
    },
    {
      key: 'items',
      label: 'Items',
      type: 'items',
      required: true,
      minItems: 3,
      maxItems: 10,
      itemDefaults: {
        // Must be non-empty because item.title is required (prevents save/validation loops).
        title: 'Nieuwe fase',
        time: '',
        text: '',
      },
      itemFields: [
        {
          key: 'time',
          label: 'Tijd / datum',
          type: 'string',
          required: false,
          maxLength: 60,
        },
        {
          key: 'title',
          label: 'Titel',
          type: 'string',
          required: true,
          maxLength: 80,
        },
        {
          key: 'text',
          label: 'Tekst',
          type: 'string',
          required: false,
          maxLength: 160,
        },
      ],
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
    title: 'Roadmap',
    subtitle: '',
    items: [
      {
        time: 'Nu',
        title: 'Intro & context',
        text: 'Waarom we hier zijn en wat je meeneemt.',
      },
      {
        time: 'Straks',
        title: 'Plan van aanpak',
        text: 'De stappen + wie wat doet.',
      },
      {
        time: 'Later',
        title: 'Q&A / beslissingen',
        text: 'Vragen, keuzes, en next actions.',
      },
    ],
    background: 'mist',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const subtitleHtml = safeSubtitleHtml(content?.subtitle);
    const items = safeItemsArr(content?.items);

    const listHtml = items.map((it, idx) => itemHtml(it, idx)).join('');
    const count = Math.max(0, Number(items.length || 0) || 0);

    return `
      <div class="slide slide-agenda-timeline is-timeline ${bg}">
        <div class="slide-inner">
          <h2 class="heading">${esc(content?.title)}</h2>
          ${subtitleHtml}
          <div class="timeline" role="list" aria-label="Timeline" data-count="${count}">
            <div class="timeline-track" aria-hidden="true"></div>
            ${listHtml}
          </div>
        </div>
      </div>
    `;
  },
};


