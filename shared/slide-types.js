import { markdownToSafeHtml } from './markdown.js';

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function curlyQuote(raw) {
  // Wrap in curly double quotes, but avoid double-wrapping if the user already typed quotes.
  let t = String(raw || '').trim();
  if (!t) return '';

  const OPEN = new Set(['"', '“', '„', '«']);
  const CLOSE = new Set(['"', '”', '“', '»']);
  if (t.length >= 2 && OPEN.has(t[0]) && CLOSE.has(t[t.length - 1])) {
    t = t.slice(1, -1).trim();
  }
  if (!t) return '';
  return `“${t}”`;
}

function bgClass(bg) {
  const v = String(bg || 'lime');
  if (v === 'mist') return 'slide-bg-mist';
  return 'slide-bg-lime';
}

export const SLIDE_TYPES = {
  'title-slide': {
    label: 'Title slide',
    fields: [
      { key: 'title', label: 'Title', type: 'string', required: true, maxLength: 120 },
      { key: 'subtitle', label: 'Subtitle', type: 'string', required: false, maxLength: 160 },
      { key: 'background', label: 'Background', type: 'enum', required: false, options: ['lime', 'mist'] },
    ],
    defaults: { title: 'New title', subtitle: '', background: 'lime' },
    renderHtml: (content) => {
      const bg = bgClass(content?.background);
      return `
        <div class="slide slide-title ${bg}">
          <div class="slide-inner">
            <div class="title">${esc(content?.title)}</div>
            ${content?.subtitle ? `<div class="subtitle">${esc(content.subtitle)}</div>` : ''}
          </div>
        </div>
      `;
    },
  },

  'content-slide': {
    label: 'Content slide',
    fields: [
      { key: 'title', label: 'Title', type: 'string', required: true, maxLength: 120 },
      { key: 'body', label: 'Body (Markdown)', type: 'markdown', required: true, maxLength: 3000 },
      { key: 'background', label: 'Background', type: 'enum', required: false, options: ['lime', 'mist'] },
    ],
    defaults: { title: 'New slide', body: '- First point\n- Second point', background: 'lime' },
    renderHtml: (content) => {
      const bg = bgClass(content?.background);
      return `
        <div class="slide slide-content ${bg}">
          <div class="slide-inner">
            <div class="heading">${esc(content?.title)}</div>
            <div class="body">${markdownToSafeHtml(content?.body || '')}</div>
          </div>
        </div>
      `;
    },
  },

  'image-text-slide': {
    label: 'Image + text (split)',
    fields: [
      { key: 'image', label: 'Image', type: 'image', required: true },
      { key: 'imageSide', label: 'Image side', type: 'enum', required: false, options: ['left', 'right'] },
      { key: 'title', label: 'Title', type: 'string', required: true, maxLength: 120 },
      { key: 'body', label: 'Body (Markdown)', type: 'markdown', required: true, maxLength: 3000 },
      { key: 'background', label: 'Background', type: 'enum', required: false, options: ['lime', 'mist'] },
    ],
    defaults: {
      image: '',
      imageSide: 'left',
      title: 'New split slide',
      body: '- Point one\n- Point two',
      background: 'lime',
    },
    renderHtml: (content) => {
      const bg = bgClass(content?.background);
      const side = content?.imageSide === 'right' ? 'is-right' : 'is-left';
      const img = content?.image ? `<img src="${esc(content.image)}" alt="Slide image" />` : '';
      return `
        <div class="slide slide-image-text ${bg}">
          <div class="slide-inner">
            <div class="split ${side}">
              <div class="media">${img}</div>
              <div class="copy">
                <div class="heading">${esc(content?.title)}</div>
                <div class="body">${markdownToSafeHtml(content?.body || '')}</div>
              </div>
            </div>
          </div>
        </div>
      `;
    },
  },

  'quote-slide': {
    label: 'Quote slide',
    fields: [
      { key: 'quote', label: 'Quote', type: 'string', required: true, maxLength: 400 },
      { key: 'authorName', label: 'Author name', type: 'string', required: true, maxLength: 80 },
      { key: 'authorTitle', label: 'Author title', type: 'string', required: true, maxLength: 120 },
    ],
    defaults: {
      quote: 'A strong quote goes here.',
      authorName: 'Name Surname',
      authorTitle: 'Function / title',
    },
    renderHtml: (content) => {
      return `
        <div class="slide slide-quote">
          <div class="slide-inner">
            <div class="quote-text">${esc(curlyQuote(content?.quote))}</div>
            <div class="quote-author">
              <div class="name">${esc(content?.authorName)}</div>
              <div class="role">${esc(content?.authorTitle)}</div>
            </div>
          </div>
        </div>
      `;
    },
  },

  'image-slide': {
    label: 'Image slide',
    fields: [
      { key: 'image', label: 'Image', type: 'image', required: true },
      { key: 'caption', label: 'Caption', type: 'string', required: false, maxLength: 160 },
      { key: 'layout', label: 'Layout', type: 'enum', required: false, options: ['full', 'centered'] },
    ],
    defaults: { image: '', caption: '', layout: 'full' },
    renderHtml: (content) => {
      const layout = content?.layout === 'centered' ? 'centered' : 'full';
      const img = content?.image ? `<img class="image" src="${esc(content.image)}" alt="Slide image" />` : '';
      const caption = content?.caption ? `<div class="caption">${esc(content.caption)}</div>` : '';
      return `
        <div class="slide slide-image slide-image-${layout}">
          <div class="slide-inner">
            ${img}
            ${caption}
          </div>
        </div>
      `;
    },
  },
};

export const THEMES = ['default'];

export function newPresentation({ title = 'Untitled presentation', theme = 'default' } = {}) {
  const now = new Date().toISOString();
  return {
    id: cryptoUuid(),
    title,
    created: now,
    modified: now,
    theme,
    slides: [newSlide({ type: 'title-slide' })],
  };
}

export function newSlide({ type }) {
  const def = SLIDE_TYPES[type];
  if (!def) throw new Error(`Unknown slide type: ${type}`);
  return {
    id: cryptoUuid(),
    type,
    content: structuredClone(def.defaults),
  };
}

export function renderSlideHtml(slide) {
  const def = SLIDE_TYPES[slide?.type];
  if (!def || typeof def.renderHtml !== 'function') {
    return `
      <div class="slide">
        <div class="slide-inner">
          <div class="heading">Unknown slide type</div>
        </div>
      </div>
    `;
  }
  return def.renderHtml(slide?.content || {});
}

export function validatePresentation(pres) {
  const errors = [];
  if (!pres || typeof pres !== 'object') return { ok: false, errors: ['Presentation must be an object'] };
  if (!isUuid(pres.id)) errors.push('Presentation.id must be a UUID');
  if (!isNonEmptyString(pres.title)) errors.push('Presentation.title is required');
  if (!isIsoString(pres.created)) errors.push('Presentation.created must be ISO-8601');
  if (!isIsoString(pres.modified)) errors.push('Presentation.modified must be ISO-8601');
  if (pres.theme && !THEMES.includes(pres.theme)) errors.push(`Presentation.theme must be one of: ${THEMES.join(', ')}`);
  if (!Array.isArray(pres.slides)) errors.push('Presentation.slides must be an array');

  for (const slide of pres.slides || []) {
    const slideErrors = validateSlide(slide);
    for (const e of slideErrors) errors.push(e);
  }

  return { ok: errors.length === 0, errors };
}

export function validateSlide(slide) {
  const errors = [];
  if (!slide || typeof slide !== 'object') return ['Slide must be an object'];
  if (!isUuid(slide.id)) errors.push('Slide.id must be a UUID');
  if (!isNonEmptyString(slide.type) || !SLIDE_TYPES[slide.type]) errors.push('Slide.type must be a known slide type');
  if (!slide.content || typeof slide.content !== 'object') errors.push('Slide.content must be an object');
  const def = SLIDE_TYPES[slide.type];
  if (!def) return errors;

  for (const field of def.fields) {
    const val = slide.content[field.key];
    if (field.required) {
      if (field.type === 'image') {
        if (!isNonEmptyString(val)) errors.push(`Slide.content.${field.key} is required`);
      } else if (!isNonEmptyString(val)) {
        errors.push(`Slide.content.${field.key} is required`);
      }
    }
    if (field.type === 'string' || field.type === 'markdown') {
      if (typeof val !== 'string') errors.push(`Slide.content.${field.key} must be a string`);
      if (field.maxLength && typeof val === 'string' && val.length > field.maxLength) {
        errors.push(`Slide.content.${field.key} exceeds max length (${field.maxLength})`);
      }
    }
    if (field.type === 'enum') {
      if (val != null && !field.options.includes(val)) errors.push(`Slide.content.${field.key} must be one of: ${field.options.join(', ')}`);
    }
  }
  return errors;
}

// --------
// Portable deck format (for export/import)
//
// This is intentionally readable and stable:
// - No UUIDs/timestamps required
// - `slides` is an array of `{ type, content }`
//
// Example:
// {
//   "format": "slidecreator.deck",
//   "version": 1,
//   "title": "My deck",
//   "theme": "default",
//   "slides": [
//     { "type": "title-slide", "content": { "title": "...", "subtitle": "", "background": "lime" } }
//   ]
// }
// --------

export function presentationToDeck(pres) {
  return {
    format: 'slidecreator.deck',
    version: 1,
    title: pres?.title || 'Untitled presentation',
    theme: pres?.theme || 'default',
    slides: (pres?.slides || []).map((s) => ({
      type: s?.type,
      content: s?.content || {},
    })),
  };
}

export function deckToPresentationParts(input) {
  // Accept either the full object or a raw slides array (super simple use-case).
  const deck = Array.isArray(input) ? { slides: input } : input || {};
  const title = typeof deck.title === 'string' && deck.title.trim() ? deck.title.trim() : 'Imported presentation';
  const theme = typeof deck.theme === 'string' && deck.theme.trim() ? deck.theme.trim() : 'default';
  const slidesRaw = Array.isArray(deck.slides) ? deck.slides : [];

  const slides = slidesRaw.map((raw) => normalizeDeckSlide(raw));
  return { title, theme, slides };
}

function normalizeDeckSlide(raw) {
  const type = typeof raw?.type === 'string' ? raw.type : '';
  const def = SLIDE_TYPES[type];
  if (!def) {
    // Unknown types are preserved as a harmless placeholder so imports never crash.
    return {
      id: cryptoUuid(),
      type: 'content-slide',
      content: {
        title: 'Unknown slide type',
        body: `This deck contains an unknown slide type: ${type || '(missing)'}`,
        background: 'mist',
      },
    };
  }

  const contentIn = raw?.content && typeof raw.content === 'object' ? raw.content : {};
  const content = structuredClone(def.defaults || {});
  for (const [k, v] of Object.entries(contentIn)) content[k] = v;

  // Light normalization for enums (avoid validation failures)
  for (const field of def.fields) {
    if (field.type === 'enum' && content[field.key] != null && !field.options.includes(content[field.key])) {
      content[field.key] = (def.defaults || {})[field.key];
    }
  }

  return { id: cryptoUuid(), type, content };
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isIsoString(v) {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

function isUuid(v) {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

function cryptoUuid() {
  // Browser-safe fallback if crypto.randomUUID isn't available.
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  // eslint-disable-next-line no-bitwise
  const rnd = (n) => (Math.random() * n) | 0;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = rnd(16);
    // eslint-disable-next-line no-bitwise
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}


