import { markdownToSafeHtml } from './markdown.js';
import { phosphorIconUrl } from './phosphor-icons.js';

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function inferAltFromUrl(urlOrPath) {
  const raw = String(urlOrPath || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    const base = decodeURIComponent(u.pathname.split('/').pop() || '');
    return humanizeFilename(base);
  } catch {
    const base = raw.split('?')[0].split('#')[0].split('/').pop() || '';
    return humanizeFilename(base);
  }
}

function humanizeFilename(filename) {
  const f = String(filename || '').trim();
  if (!f) return '';
  const noExt = f.replace(/\.[a-z0-9]{2,5}$/i, '');
  const cleaned = noExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  // Capitalize first letter, keep the rest as-is.
  return cleaned[0].toUpperCase() + cleaned.slice(1);
}

function pickAltText({
  explicit,
  src,
  fallbacks = [],
  hardFallback = '',
} = {}) {
  const e = String(explicit || '').trim();
  if (e) return e;
  for (const f of fallbacks) {
    const t = String(f || '').trim();
    if (t) return t;
  }
  const inferred = inferAltFromUrl(src);
  if (inferred) return inferred;
  return String(hardFallback || '').trim();
}

const TITLE_BG_PRESETS = [
  '/assets/images/backgrounds/backgroundpic-1.jpg',
  '/assets/images/backgrounds/backgroundpic-2.jpeg',
  '/assets/images/backgrounds/backgroundpic-3.jpeg',
  '/assets/images/backgrounds/backgroundpic-4.jpeg',
  '/assets/images/backgrounds/backgroundpic-5.jpeg',
  '/assets/images/backgrounds/backgroundpic-6.jpeg',
];

function pickRandom(arr) {
  const a = Array.isArray(arr) ? arr : [];
  if (!a.length) return '';
  return a[Math.floor(Math.random() * a.length)];
}

function normalizeUrl(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  // Allow protocol-relative URLs too (//...)
  if (/^https?:\/\//i.test(t) || t.startsWith('//'))
    return t;
  return t;
}

function looksLikeUuid(s) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(s || '').trim()
  );
}

function youtubeEmbedUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(
      raw.startsWith('//') ? `https:${raw}` : raw
    );
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').trim();
      if (!id) return '';
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
        id
      )}?rel=0&modestbranding=1`;
    }
    if (
      host.endsWith('youtube.com') ||
      host.endsWith('youtube-nocookie.com')
    ) {
      const v = u.searchParams.get('v');
      if (v) {
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
          v
        )}?rel=0&modestbranding=1`;
      }
      const m = u.pathname.match(/\/embed\/([^/]+)/);
      if (m?.[1]) {
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
          m[1]
        )}?rel=0&modestbranding=1`;
      }
      const s = u.pathname.match(/\/shorts\/([^/]+)/);
      if (s?.[1]) {
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
          s[1]
        )}?rel=0&modestbranding=1`;
      }
    }
  } catch {
    // ignore
  }
  return '';
}

function vimeoEmbedUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(
      raw.startsWith('//') ? `https:${raw}` : raw
    );
    const host = u.hostname.toLowerCase();
    if (host.endsWith('vimeo.com')) {
      let id = '';
      const m1 = u.pathname.match(/\/video\/(\d+)/);
      if (m1?.[1]) id = m1[1];
      else {
        const m2 = u.pathname.match(/\/(\d+)/);
        if (m2?.[1]) id = m2[1];
      }
      if (!id) return '';
      return `https://player.vimeo.com/video/${encodeURIComponent(
        id
      )}`;
    }
  } catch {
    // ignore
  }
  return '';
}

function appendQuery(url, params) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(
      raw.startsWith('//') ? `https:${raw}` : raw
    );
    for (const [k, v] of Object.entries(params || {})) {
      if (v == null) continue;
      u.searchParams.set(k, String(v));
    }
    return u.toString();
  } catch {
    // Fallback: only append if it doesn't already have a query string.
    const qs = Object.entries(params || {})
      .filter(([, v]) => v != null)
      .map(
        ([k, v]) =>
          `${encodeURIComponent(k)}=${encodeURIComponent(
            String(v)
          )}`
      )
      .join('&');
    if (!qs) return raw;
    return raw.includes('?')
      ? `${raw}&${qs}`
      : `${raw}?${qs}`;
  }
}

function bunnyEmbedUrlFromInput(
  input,
  { libraryId = '366590' } = {}
) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  // If user pasted the Bunny "play" URL, convert it to an embed URL.
  // Example: https://iframe.mediadelivery.net/play/366590/<uuid>
  if (/iframe\.mediadelivery\.net\/play\//i.test(raw)) {
    try {
      const u = new URL(
        raw.startsWith('//') ? `https:${raw}` : raw
      );
      const m = u.pathname.match(
        /\/play\/(\d+)\/([0-9a-f-]{36})/i
      );
      if (m?.[1] && m?.[2]) {
        const lib = m[1];
        const id = m[2];
        return `https://iframe.mediadelivery.net/embed/${encodeURIComponent(
          lib
        )}/${encodeURIComponent(id)}`;
      }
    } catch {
      // ignore
    }
  }

  if (/iframe\.mediadelivery\.net\/embed\//i.test(raw)) {
    return normalizeUrl(raw);
  }
  if (looksLikeUuid(raw)) {
    return `https://iframe.mediadelivery.net/embed/${encodeURIComponent(
      libraryId
    )}/${encodeURIComponent(raw)}`;
  }
  return '';
}

const BUNNY_PLAYER_COLORS = {
  // Brand palette (hex without #) for Bunny Stream embeds.
  primaryColor: 'dbff00',
  controlsColor: 'dbff00',
  accentColor: '375c5d',
};

function curlyQuote(raw) {
  // Wrap in curly double quotes, but avoid double-wrapping if the user already typed quotes.
  let t = String(raw || '').trim();
  if (!t) return '';

  const OPEN = new Set(['"', '“', '„', '«']);
  const CLOSE = new Set(['"', '”', '“', '»']);
  if (
    t.length >= 2 &&
    OPEN.has(t[0]) &&
    CLOSE.has(t[t.length - 1])
  ) {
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

function hash32(str) {
  // Small deterministic hash for seeding PRNG (FNV-1a style).
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    // eslint-disable-next-line no-bitwise
    h = (h * 0x01000193) >>> 0;
  }
  // eslint-disable-next-line no-bitwise
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    // eslint-disable-next-line no-bitwise
    a = (a + 0x6d2b79f5) >>> 0;
    // eslint-disable-next-line no-bitwise
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    // eslint-disable-next-line no-bitwise
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    // eslint-disable-next-line no-bitwise
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function pct(n) {
  return `${Math.round(n)}%`;
}

function gradientVarsForSlide(slideId, salt) {
  if (!slideId) return null;
  const rnd = mulberry32(hash32(`${salt}:${slideId}`));

  // Base positions (similar to current quote), with small deterministic jitter.
  // g1: top-middle-ish, slightly right
  // g2: bottom-right
  // g3: bottom-left
  const g1x = clamp(56 + rnd() * 12, 52, 68);
  const g1y = clamp(10 + rnd() * 18, 8, 32);
  const g2x = clamp(84 + rnd() * 14, 70, 96);
  const g2y = clamp(72 + rnd() * 20, 58, 96);
  const g3x = clamp(8 + rnd() * 18, 4, 30);
  const g3y = clamp(72 + rnd() * 20, 58, 96);

  return {
    '--g1x': pct(g1x),
    '--g1y': pct(g1y),
    '--g2x': pct(g2x),
    '--g2y': pct(g2y),
    '--g3x': pct(g3x),
    '--g3y': pct(g3y),
  };
}

function styleAttrFromVars(vars) {
  if (!vars) return '';
  const parts = Object.entries(vars).map(
    ([k, v]) => `${k}:${v}`
  );
  return ` style="${parts.join(';')}"`;
}

export const SLIDE_TYPES = {
  'title-slide': {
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
      const isTransparent =
        content?.background === 'transparent';
      const bg = isTransparent
        ? ''
        : bgClass(content?.background);
      const hasBgImageKey =
        !!content &&
        typeof content === 'object' &&
        Object.prototype.hasOwnProperty.call(
          content,
          'bgImage'
        );
      const bgImage =
        typeof content?.bgImage === 'string'
          ? content.bgImage.trim()
          : '';
      // Back-compat: old decks never stored bgImage, but relied on a hardcoded background.
      // Use a deterministic default image ONLY when the key is missing.
      const legacyBg = hasBgImageKey
        ? bgImage
        : TITLE_BG_PRESETS[0];
      const bgImgHtml = legacyBg
        ? `<img class="slide-bg" src="${esc(
            legacyBg
          )}" alt="" aria-hidden="true" />`
        : '';
      const subtitle = content?.subtitle
        ? `<p class="subtitle">${esc(
            content.subtitle
          )}</p>`
        : '';
      return `
        <div class="slide slide-title ${bg}${
        isTransparent ? ' is-transparent' : ''
      }">
          <div class="slide-inner">
            ${bgImgHtml}
            <header class="title-bar">
              <div class="title-text">
                <h1 class="title">${esc(
                  content?.title
                )}</h1>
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
  },

  'chapter-title-slide': {
    label: 'Sectietitel',
    fields: [
      {
        key: 'title',
        label: 'Titel',
        type: 'string',
        required: true,
        maxLength: 140,
      },
    ],
    defaults: { title: 'Chapter title' },
    renderHtml: (content, slide) => {
      const vars = gradientVarsForSlide(
        slide?.id,
        'chapter'
      );
      return `
        <div class="slide slide-chapter-title"${styleAttrFromVars(
          vars
        )}>
          <div class="slide-inner">
            <h1 class="title">${esc(content?.title)}</h1>
          </div>
        </div>
      `;
    },
  },

  'content-slide': {
    label: 'Inhouddia',
    fields: [
      {
        key: 'title',
        label: 'Titel',
        type: 'string',
        required: true,
        maxLength: 120,
      },
      {
        key: 'layout',
        label: 'Indeling',
        type: 'enum',
        required: false,
        options: ['two-column', 'one-column'],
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
      title: 'Nieuwe slide',
      layout: 'two-column',
      body: '- Eerste punt\n- Tweede punt',
      background: 'lime',
    },
    renderHtml: (content) => {
      const bg = bgClass(content?.background);
      const layout =
        content?.layout === 'one-column'
          ? 'is-one-col'
          : 'is-two-col';
      return `
        <div class="slide slide-content ${layout} ${bg}">
          <div class="slide-inner">
            <h2 class="heading">${esc(
              content?.title
            )}</h2>
            <div class="body">${markdownToSafeHtml(
              content?.body || ''
            )}</div>
          </div>
        </div>
      `;
    },
  },

  'split-partner-title-slide': {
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
      logos: [
        '/assets/images/partnerlogos/cif.svg',
        '/assets/images/partnerlogos/tno.svg',
      ],
      bgImage:
        '/assets/images/backgrounds/backgroundpic-1.jpg',
      label: 'PARTNER',
      title: 'Slide-titel',
      subtitle: 'Optionele ondertitel',
    },
    renderHtml: (content) => {
      const logos = Array.isArray(content?.logos)
        ? content.logos
        : [];
      const logosHtml = logos
        .filter((u) => typeof u === 'string' && u.trim())
        .slice(0, 5)
        .map(
          (u) =>
            `<img class="partner-logo" src="${esc(
              u
            )}" alt="${esc(
              pickAltText({
                src: u,
                hardFallback: 'Partner logo',
              })
            )}" />`
        )
        .join('');

      const bg =
        typeof content?.bgImage === 'string' &&
        content.bgImage.trim()
          ? content.bgImage.trim()
          : '/assets/images/backgrounds/backgroundpic-1.jpg';
      const label = content?.label
        ? `<div class="badge">${esc(content.label)}</div>`
        : '';
      const subtitle = content?.subtitle
        ? `<p class="subtitle">${esc(
            content.subtitle
          )}</p>`
        : '';

      return `
        <div class="slide slide-partner-split">
          <div class="slide-inner">
            <div class="split-50">
              <div class="left">
                <div class="logo-stack">${logosHtml}</div>
              </div>
              <div class="right">
                <img class="bg" src="${esc(
                  bg
                )}" alt="" aria-hidden="true" />
                <div class="overlay" aria-hidden="true"></div>
                <div class="text">
                  ${label}
                  <h2 class="title">${esc(
                    content?.title
                  )}</h2>
                  ${subtitle}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    },
  },

  'image-text-slide': {
    label: 'Img + tekst',
    fields: [
      {
        key: 'image',
        label: 'Afbeelding',
        type: 'image',
        required: true,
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
      const alt = pickAltText({
        explicit: altNl || altEn || content?.alt,
        src: content?.image,
        fallbacks: [content?.title],
        hardFallback: 'Image',
      });
      const img = content?.image
        ? `<img src="${esc(
            content.image
          )}" alt="${esc(alt)}" />`
        : '';
      return `
        <div class="slide slide-image-text ${bg} ${fit}">
          <div class="slide-inner">
            <div class="split ${side}">
              <div class="media">${img}</div>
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
  },

  'video-slide': {
    label: 'Videodia',
    fields: [
      {
        key: 'title',
        label: 'Titel (optioneel)',
        type: 'string',
        required: false,
        maxLength: 100,
      },
      {
        key: 'source',
        label:
          'Video-URL of Bunny-ID (YouTube/Vimeo-URL, Bunny embed-URL of Bunny video-UUID)',
        type: 'string',
        required: true,
        maxLength: 400,
      },
      {
        key: 'background',
        label: 'Achtergrond',
        type: 'enum',
        required: false,
        options: ['lime', 'mist'],
      },
      {
        key: 'autoplay',
        label: 'Automatisch afspelen',
        type: 'enum',
        required: false,
        options: ['off', 'on'],
      },
      {
        key: 'bunnyLibraryId',
        label: 'Bunny library-ID (optioneel)',
        type: 'string',
        required: false,
        maxLength: 20,
      },
    ],
    defaults: {
      title: '',
      // Default Bunny video: "Ride the immersive wave"
      source: '3045cc09-605c-40d9-aa76-9ace93e7f637',
      background: 'mist',
      autoplay: 'off',
      bunnyLibraryId: '366590',
    },
    renderHtml: (content, slide, ctx) => {
      const bg = bgClass(content?.background || 'mist');
      const isThumb = ctx?.mode === 'thumb';
      const autoplayOn =
        !isThumb && content?.autoplay === 'on';
      const title =
        typeof content?.title === 'string' &&
        content.title.trim()
          ? `<h2 class="heading">${esc(
              content.title.trim()
            )}</h2>`
          : '';

      const sourceRaw = String(
        content?.source || ''
      ).trim();
      const libId =
        typeof content?.bunnyLibraryId === 'string' &&
        content.bunnyLibraryId.trim()
          ? content.bunnyLibraryId.trim()
          : '366590';

      const yt = youtubeEmbedUrl(sourceRaw);
      const vm = vimeoEmbedUrl(sourceRaw);
      const bunny = bunnyEmbedUrlFromInput(sourceRaw, {
        libraryId: libId,
      });

      let embed = '';
      let provider = '';
      let needsPlayerJs = false;
      if (yt) {
        provider = 'youtube';
        embed = appendQuery(
          yt,
          autoplayOn
            ? { autoplay: 1, mute: 1 }
            : isThumb
            ? { autoplay: 0, mute: 1 }
            : { autoplay: 0 }
        );
      } else if (vm) {
        provider = 'vimeo';
        embed = appendQuery(
          vm,
          autoplayOn
            ? { autoplay: 1, muted: 1 }
            : isThumb
            ? { autoplay: 0, muted: 1 }
            : { autoplay: 0 }
        );
      } else if (bunny) {
        provider = 'bunny';
        embed = appendQuery(
          bunny,
          autoplayOn
            ? {
                autoplay: 'true',
                loop: 'true',
                muted: 'true',
                preload: 'true',
                responsive: 'true',
                ...BUNNY_PLAYER_COLORS,
              }
            : {
                // Thumbnails must never produce sound (or autoplay).
                ...(isThumb
                  ? { autoplay: 'false', muted: 'true' }
                  : {}),
                preload: 'true',
                responsive: 'true',
                ...BUNNY_PLAYER_COLORS,
              }
        );
        needsPlayerJs = !isThumb;
      }

      const iframeId = `video-${esc(
        slide?.id || cryptoUuid()
      )}`;
      const allow = isThumb
        ? 'accelerometer; gyroscope; encrypted-media; picture-in-picture; fullscreen'
        : 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen';
      const iframeTitle = pickAltText({
        explicit: content?.title,
        fallbacks: [
          provider ? `${provider} video` : '',
          'Video',
        ],
        hardFallback: 'Video',
      });
      const frame = embed
        ? `
            <div class="video-frame">
              <iframe
                id="${iframeId}"
                class="video-iframe"
                src="${esc(embed)}"
                title="${esc(iframeTitle)}"
                frameborder="0"
                loading="lazy"
                allow="${allow}"
                allowfullscreen
                data-video-provider="${esc(provider)}"
                ${
                  needsPlayerJs
                    ? 'data-bunny-playerjs="1"'
                    : ''
                }
              ></iframe>
            </div>
          `
        : `
            <div class="video-empty">
              <div class="help">Paste a YouTube/Vimeo URL or a Bunny video UUID.</div>
            </div>
          `;

      return `
        <div class="slide slide-video ${bg}">
          <div class="slide-inner">
            ${title}
            ${frame}
          </div>
        </div>
      `;
    },
  },

  'stock-team-overview-slide': {
    label: 'Teamoverzicht',
    fields: [
      {
        key: 'lang',
        label: 'Taal',
        type: 'enum',
        required: false,
        options: ['nl', 'en'],
      },
    ],
    defaults: { lang: 'nl' },
    renderHtml: (content) => {
      const lang = content?.lang === 'en' ? 'en' : 'nl';

      const t =
        lang === 'en'
          ? {
              title: 'Team overview',
              program: 'Program team',
              liaisons: 'Liaisons',
            }
          : {
              title: 'Teamoverzicht',
              program: 'Programmateam',
              liaisons: 'Liaisons',
            };

      const programTeam = [
        {
          name: 'Heleen Rouw',
          role:
            lang === 'en'
              ? 'Program director'
              : 'Programmadirecteur',
          img: '/assets/images/team/Heleen-Rouw-voorzitter-3.avif',
        },
        {
          name: 'Christel van Grinsven',
          role:
            lang === 'en'
              ? 'Program secretary'
              : 'Programmasecretaris',
          img: '/assets/images/team/foto-Christel.jpeg',
        },
        {
          name: 'Dominique van Ratingen',
          role:
            lang === 'en'
              ? 'Project lead Innovation & Scaling'
              : 'Projectleider Innovatie & Opschaling',
          img: '/assets/images/team/foto-Dominique.jpeg',
        },
        {
          name: 'Ferry Hogeboom',
          role:
            lang === 'en'
              ? 'Project lead Community & Events'
              : 'Projectleider Community & Events',
          img: '/assets/images/team/foto-Ferry.jpeg',
        },
        {
          name: 'Jaap Stronks',
          role:
            lang === 'en'
              ? 'Project lead Marketing & Communication'
              : 'Projectleider Marketing & Communicatie',
          img: '/assets/images/team/foto-Jaap.jpeg',
        },
        {
          name: 'Annemaryn Koedood',
          role:
            lang === 'en'
              ? 'Communication & content specialist'
              : 'Communicatie- en contentspecialist',
          img: '/assets/images/team/annemaryn-koedood.jpeg',
        },
      ];

      const liaisons = [
        {
          name: 'Joram Nauta',
          role: 'TNO',
          img: '/assets/images/team/joram_nauta_edv0269_500x500_copy_2-2.avif',
        },
        {
          name: 'Carmen Biemond-Wijermans',
          role: 'RVO',
          img: '/assets/images/team/Carmen-Biemond-Wijermans.avif',
        },
        {
          name: 'Tim Terpstra',
          role: 'Stimuleringsfonds',
          img: '/assets/images/team/Tim-Terpstra-2.avif',
        },
        {
          name: 'Isjah Koppejan',
          role:
            lang === 'en'
              ? 'Dutch Research Council for Applied Sciences (Regieorgaan SIA)'
              : 'Nationaal Regieorgaan Praktijkgericht Onderzoek SIA',
          img: '/assets/images/team/isjah-koppejan.avif',
        },
      ];

      const personCard = (p) => `
        <div class="stock-team-person" role="group" aria-label="${esc(
          p.name
        )}">
          <div class="stock-team-photo">
            <img src="${esc(p.img)}" alt="${esc(p.name)}" />
          </div>
          <div class="stock-team-name">${esc(p.name)}</div>
          <div class="stock-team-role">${esc(p.role)}</div>
        </div>
      `;

      return `
        <div class="slide slide-stock-team slide-bg-mist">
          <div class="slide-inner">
            <div class="stock-team-header">
              <h2 class="stock-team-title">${esc(
                t.title
              )}</h2>
            </div>

            <div class="stock-team-grid">
              <section class="stock-team-section">
                <h3 class="stock-team-section-title">${esc(
                  t.program
                )}</h3>
                <div class="stock-team-people stock-team-people-3">
                  ${programTeam.map(personCard).join('')}
                </div>
              </section>

              <section class="stock-team-section">
                <h3 class="stock-team-section-title">${esc(
                  t.liaisons
                )}</h3>
                <div class="stock-team-people stock-team-people-2">
                  ${liaisons.map(personCard).join('')}
                </div>
              </section>
            </div>
          </div>
        </div>
      `;
    },
  },

  'card-stack-slide': {
    label: '4 kaarten',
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
        maxLength: 200,
      },
      {
        key: 'cardCount',
        label: 'Kaarten',
        type: 'enum',
        required: false,
        options: ['1', '2', '3', '4'],
      },
      {
        key: 'card1Label',
        label: 'Kaart 1 label',
        type: 'string',
        required: false,
        maxLength: 40,
      },
      {
        key: 'card1Body',
        label: 'Kaart 1 inhoud (Markdown)',
        type: 'markdown',
        required: false,
        maxLength: 900,
      },
      {
        key: 'card2Label',
        label: 'Kaart 2 label',
        type: 'string',
        required: false,
        maxLength: 40,
      },
      {
        key: 'card2Body',
        label: 'Kaart 2 inhoud (Markdown)',
        type: 'markdown',
        required: false,
        maxLength: 900,
      },
      {
        key: 'card3Label',
        label: 'Kaart 3 label',
        type: 'string',
        required: false,
        maxLength: 40,
      },
      {
        key: 'card3Body',
        label: 'Kaart 3 inhoud (Markdown)',
        type: 'markdown',
        required: false,
        maxLength: 900,
      },
      {
        key: 'card4Label',
        label: 'Kaart 4 label',
        type: 'string',
        required: false,
        maxLength: 40,
      },
      {
        key: 'card4Body',
        label: 'Kaart 4 inhoud (Markdown)',
        type: 'markdown',
        required: false,
        maxLength: 900,
      },
    ],
    defaults: {
      title: 'What we’re building',
      subtitle: 'Four key focus areas',
      cardCount: '4',
      card1Label: 'Insight',
      card1Body: '- First point\n- Second point',
      card2Label: 'Design',
      card2Body: '- First point\n- Second point',
      card3Label: 'Build',
      card3Body: '- First point\n- Second point',
      card4Label: 'Launch',
      card4Body: '- First point\n- Second point',
    },
    renderHtml: (content) => {
      const count = Math.max(
        1,
        Math.min(4, Number(content?.cardCount || 4) || 4)
      );
      const subtitle =
        typeof content?.subtitle === 'string' &&
        content.subtitle.trim()
          ? `<p class="subtitle">${esc(
              content.subtitle.trim()
            )}</p>`
          : '';

      const palette = [
        { bg: '#dbff00', fg: '#0b0b0b' }, // brand yellow/lime
        { bg: '#375c5d', fg: '#ffffff' }, // brand teal
        { bg: '#06090b', fg: '#ffffff' }, // near-black
        { bg: '#084272', fg: '#ffffff' }, // optional deep blue
      ];

      const cards = [];
      for (let i = 1; i <= count; i += 1) {
        const label = String(
          content?.[`card${i}Label`] || ''
        ).trim();
        const bodyRaw = String(
          content?.[`card${i}Body`] || ''
        ).trim();
        const c = palette[(i - 1) % palette.length];
        cards.push(`
          <div class="card-stack-row" role="group" aria-label="${esc(
            label || `Card ${i}`
          )}">
            <div class="card-stack-label" style="--cs-label-bg:${
              c.bg
            }; --cs-label-fg:${c.fg}">
              ${esc(label || `Card ${i}`)}
            </div>
            <div class="card-stack-body">
              ${markdownToSafeHtml(bodyRaw)}
            </div>
          </div>
        `);
      }

      return `
        <div class="slide slide-card-stack slide-bg-mist" data-card-count="${count}">
          <div class="slide-inner">
            <div class="header">
              <h2 class="title">${esc(
                content?.title
              )}</h2>
              ${subtitle}
            </div>
            <div class="card-stack">
              ${cards.join('')}
            </div>
          </div>
        </div>
      `;
    },
  },

  'icon-card-grid-slide': {
    label: 'Iconen kaarten',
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
        maxLength: 200,
      },
      {
        key: 'cardCount',
        label: 'Kaarten',
        type: 'enum',
        required: false,
        options: ['1', '2', '3', '4', '5', '6'],
      },

      // 1..6 cards: icon + title + body
      ...Array.from({ length: 6 }, (_, idx) => {
        const i = idx + 1;
        return [
          {
            key: `card${i}Icon`,
            label: `Kaart ${i} pictogram`,
            type: 'string',
            required: false,
            maxLength: 40,
          },
          {
            key: `card${i}Title`,
            label: `Kaart ${i} titel`,
            type: 'string',
            required: false,
            maxLength: 80,
          },
          {
            key: `card${i}Body`,
            label: `Kaart ${i} tekst`,
            type: 'markdown',
            required: false,
            maxLength: 700,
          },
        ];
      }).flat(),
    ],
    defaults: {
      title: 'Nieuwe titel',
      subtitle: 'Optionele ondertitel',
      cardCount: '6',
      card1Icon: 'lightbulb',
      card1Title: 'Inzicht',
      card1Body: 'Korte uitleg.',
      card2Icon: 'target',
      card2Title: 'Focus',
      card2Body: 'Korte uitleg.',
      card3Icon: 'users',
      card3Title: 'Samen',
      card3Body: 'Korte uitleg.',
      card4Icon: 'gear',
      card4Title: 'Proces',
      card4Body: 'Korte uitleg.',
      card5Icon: 'trend-up',
      card5Title: 'Groei',
      card5Body: 'Korte uitleg.',
      card6Icon: 'shield-check',
      card6Title: 'Kwaliteit',
      card6Body: 'Korte uitleg.',
    },
    renderHtml: (content) => {
      const count = Math.max(
        1,
        Math.min(6, Number(content?.cardCount || 6) || 6)
      );

      const subtitle =
        typeof content?.subtitle === 'string' &&
        content.subtitle.trim()
          ? `<p class="subtitle">${esc(
              content.subtitle.trim()
            )}</p>`
          : '';

      const cards = [];
      for (let i = 1; i <= 6; i += 1) {
        const isEmpty = i > count;
        const iconName = String(
          content?.[`card${i}Icon`] || ''
        ).trim();
        const iconSrc = phosphorIconUrl(iconName);
        const title = String(
          content?.[`card${i}Title`] || ''
        ).trim();
        const bodyRaw = String(
          content?.[`card${i}Body`] || ''
        ).trim();

        const iconHtml = iconSrc
          ? `<img class="icon-card-icon-img" src="${esc(
              iconSrc
            )}" alt="" />`
          : `<div class="icon-card-icon-fallback" aria-hidden="true"></div>`;

        cards.push(`
          <div class="icon-card${
            isEmpty ? ' is-empty' : ''
          }" role="group" ${
          isEmpty ? 'aria-hidden="true"' : ''
        }>
            <div class="icon-card-icon">
              ${iconHtml}
            </div>
            <div class="icon-card-body">
              <h3 class="icon-card-title">${esc(
                title || 'Titel'
              )}</h3>
              <div class="icon-card-text">
                ${markdownToSafeHtml(bodyRaw)}
              </div>
            </div>
          </div>
        `);
      }

      return `
        <div class="slide slide-icon-card-grid">
          <div class="slide-inner">
            <div class="header">
              <h2 class="title">${esc(
                content?.title
              )}</h2>
              ${subtitle}
            </div>
            <div class="icon-card-grid" data-card-count="${count}">
              ${cards.join('')}
            </div>
          </div>
        </div>
      `;
    },
  },

  'payoff-slide': {
    label: 'Payoff',
    fields: [],
    defaults: {},
    renderHtml: () => {
      const logo =
        '/assets/images/partnerlogos/ciiic_combilogo_rgb_zwartwit.png';
      return `
        <div class="slide slide-payoff slide-bg-lime">
          <div class="slide-inner">
            <img class="payoff-logo" src="${esc(
              logo
            )}" alt="CIIIC" />
          </div>
        </div>
      `;
    },
  },

  'quote-slide': {
    label: 'Citaatdia',
    fields: [
      {
        key: 'quote',
        label: 'Citaat',
        type: 'string',
        required: true,
        maxLength: 400,
      },
      {
        key: 'authorName',
        label: 'Naam',
        type: 'string',
        required: true,
        maxLength: 80,
      },
      {
        key: 'authorTitle',
        label: 'Functie / titel',
        type: 'string',
        required: true,
        maxLength: 120,
      },
    ],
    defaults: {
      quote: 'A strong quote goes here.',
      authorName: 'Name Surname',
      authorTitle: 'Function / title',
    },
    renderHtml: (content, slide) => {
      const vars = gradientVarsForSlide(slide?.id, 'quote');
      return `
        <div class="slide slide-quote"${styleAttrFromVars(
          vars
        )}>
          <div class="slide-inner">
            <blockquote class="quote-text">
              <p>${esc(curlyQuote(content?.quote))}</p>
            </blockquote>
            <footer class="quote-author">
              <div class="name">${esc(
                content?.authorName
              )}</div>
              <div class="role">${esc(
                content?.authorTitle
              )}</div>
            </footer>
          </div>
        </div>
      `;
    },
  },

  'image-slide': {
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
        required: true,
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
      const layout =
        content?.layout === 'centered'
          ? 'centered'
          : 'full';
      const title = content?.title
        ? `<h2 class="img-title">${esc(
            content.title
          )}</h2>`
        : '';
      const subtitle = content?.subtitle
        ? `<p class="img-subtitle">${esc(
            content.subtitle
          )}</p>`
        : '';
      const heading =
        title || subtitle
          ? `<div class="img-heading">${title}${subtitle}</div>`
          : '';
      const altNl =
        typeof content?.altNl === 'string'
          ? content.altNl.trim()
          : '';
      const altEn =
        typeof content?.altEn === 'string'
          ? content.altEn.trim()
          : '';
      const alt = pickAltText({
        explicit: altNl || altEn || content?.alt,
        src: content?.image,
        fallbacks: [
          content?.caption,
          content?.title,
          content?.subtitle,
        ],
        hardFallback: 'Image',
      });
      const img = content?.image
        ? `<img class="image" src="${esc(
            content.image
          )}" alt="${esc(alt)}" />`
        : '';
      const caption = content?.caption
        ? `<figcaption class="caption">${esc(
            content.caption
          )}</figcaption>`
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
  },
};

export const THEMES = ['default'];

export function newPresentation({
  title = 'Untitled presentation',
  theme = 'default',
} = {}) {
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
  const slide = {
    id: cryptoUuid(),
    type,
    content: structuredClone(def.defaults),
    notes: '',
  };
  if (type === 'title-slide') {
    const bgImage =
      typeof slide.content.bgImage === 'string'
        ? slide.content.bgImage.trim()
        : '';
    if (!bgImage)
      slide.content.bgImage = pickRandom(TITLE_BG_PRESETS);
  }
  return slide;
}

export function renderSlideHtml(slide, ctx = {}) {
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
  return def.renderHtml(slide?.content || {}, slide, ctx);
}

export function validatePresentation(pres) {
  const errors = [];
  if (!pres || typeof pres !== 'object')
    return {
      ok: false,
      errors: ['Presentation must be an object'],
    };
  if (!isUuid(pres.id))
    errors.push('Presentation.id must be a UUID');
  if (!isNonEmptyString(pres.title))
    errors.push('Presentation.title is required');
  if (!isIsoString(pres.created))
    errors.push('Presentation.created must be ISO-8601');
  if (!isIsoString(pres.modified))
    errors.push('Presentation.modified must be ISO-8601');
  if (pres.theme && !THEMES.includes(pres.theme))
    errors.push(
      `Presentation.theme must be one of: ${THEMES.join(
        ', '
      )}`
    );
  if (!Array.isArray(pres.slides))
    errors.push('Presentation.slides must be an array');

  for (const slide of pres.slides || []) {
    const slideErrors = validateSlide(slide);
    for (const e of slideErrors) errors.push(e);
  }

  return { ok: errors.length === 0, errors };
}

export function validateSlide(slide) {
  const errors = [];
  if (!slide || typeof slide !== 'object')
    return ['Slide must be an object'];
  if (!isUuid(slide.id))
    errors.push('Slide.id must be a UUID');
  if (
    !isNonEmptyString(slide.type) ||
    !SLIDE_TYPES[slide.type]
  )
    errors.push('Slide.type must be a known slide type');
  if (!slide.content || typeof slide.content !== 'object')
    errors.push('Slide.content must be an object');
  if (
    slide.notes != null &&
    typeof slide.notes !== 'string'
  )
    errors.push('Slide.notes must be a string');
  const def = SLIDE_TYPES[slide.type];
  if (!def) return errors;

  for (const field of def.fields) {
    const val = slide.content[field.key];
    if (field.required) {
      if (field.type === 'image') {
        if (!isNonEmptyString(val))
          errors.push(
            `Slide.content.${field.key} is required`
          );
      } else if (field.type === 'images') {
        if (
          !Array.isArray(val) ||
          val.filter((v) => isNonEmptyString(v)).length ===
            0
        )
          errors.push(
            `Slide.content.${field.key} is required`
          );
      } else if (!isNonEmptyString(val)) {
        errors.push(
          `Slide.content.${field.key} is required`
        );
      }
    }
    if (
      field.type === 'string' ||
      field.type === 'markdown'
    ) {
      // Optional text fields may be missing/null in older decks or external integrations.
      // Only enforce string type when the value is present.
      if (val != null && typeof val !== 'string')
        errors.push(
          `Slide.content.${field.key} must be a string`
        );
      if (
        field.maxLength &&
        typeof val === 'string' &&
        val.length > field.maxLength
      ) {
        errors.push(
          `Slide.content.${field.key} exceeds max length (${field.maxLength})`
        );
      }
    }
    if (field.type === 'images') {
      if (!Array.isArray(val))
        errors.push(
          `Slide.content.${field.key} must be an array`
        );
      else {
        const bad = val.filter(
          (v) => typeof v !== 'string' || !v.trim()
        );
        if (bad.length)
          errors.push(
            `Slide.content.${field.key} must be an array of non-empty strings`
          );
        if (field.maxItems && val.length > field.maxItems)
          errors.push(
            `Slide.content.${field.key} must have at most ${field.maxItems} items`
          );
      }
    }
    if (field.type === 'enum') {
      if (val != null && !field.options.includes(val))
        errors.push(
          `Slide.content.${
            field.key
          } must be one of: ${field.options.join(', ')}`
        );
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
  const deck = Array.isArray(input)
    ? { slides: input }
    : input || {};
  const title =
    typeof deck.title === 'string' && deck.title.trim()
      ? deck.title.trim()
      : 'Imported presentation';
  const theme =
    typeof deck.theme === 'string' && deck.theme.trim()
      ? deck.theme.trim()
      : 'default';
  const slidesRaw = Array.isArray(deck.slides)
    ? deck.slides
    : [];

  const slides = slidesRaw.map((raw) =>
    normalizeDeckSlide(raw)
  );
  return { title, theme, slides };
}

function normalizeDeckSlide(raw) {
  const type =
    typeof raw?.type === 'string' ? raw.type : '';
  const def = SLIDE_TYPES[type];
  if (!def) {
    // Unknown types are preserved as a harmless placeholder so imports never crash.
    return {
      id: cryptoUuid(),
      type: 'content-slide',
      content: {
        title: 'Unknown slide type',
        body: `This deck contains an unknown slide type: ${
          type || '(missing)'
        }`,
        background: 'mist',
      },
    };
  }

  const contentIn =
    raw?.content && typeof raw.content === 'object'
      ? raw.content
      : {};
  const content = structuredClone(def.defaults || {});

  // Merge input content into defaults, but never overwrite required fields with "empty" values.
  const fieldByKey = new Map(
    (def.fields || []).map((f) => [f.key, f])
  );
  for (const [k, v] of Object.entries(contentIn)) {
    const field = fieldByKey.get(k);
    if (!field) {
      // Allow unknown keys (forward-compatible), but ignore explicit null/undefined.
      if (v != null) content[k] = v;
      continue;
    }

    // Normalize by field type/requirements so imports (and AI outputs) can't break validation.
    if (field.type === 'enum') {
      if (
        typeof v === 'string' &&
        field.options.includes(v)
      )
        content[k] = v;
      continue;
    }
    if (field.type === 'image') {
      if (typeof v === 'string' && v.trim())
        content[k] = v.trim();
      // If missing/empty, keep default (prevents required image fields from being blanked)
      continue;
    }
    if (field.type === 'images') {
      if (Array.isArray(v)) {
        const cleaned = v
          .filter((x) => typeof x === 'string' && x.trim())
          .map((x) => x.trim());
        const limited = field.maxItems
          ? cleaned.slice(0, field.maxItems)
          : cleaned;
        if (field.required && limited.length === 0)
          continue; // don't blank required fields
        content[k] = limited;
      }
      continue;
    }
    if (
      field.type === 'string' ||
      field.type === 'markdown'
    ) {
      if (typeof v !== 'string') continue;
      const t = v;
      if (field.required && !t.trim()) continue; // don't blank required fields
      content[k] = t;
      continue;
    }

    // Fallback: accept non-null values.
    if (v != null) content[k] = v;
  }

  // Light normalization for enums (avoid validation failures)
  for (const field of def.fields) {
    if (
      field.type === 'enum' &&
      content[field.key] != null &&
      !field.options.includes(content[field.key])
    ) {
      content[field.key] = (def.defaults || {})[field.key];
    }
  }

  // Type-specific normalization for back-compat and better defaults.
  if (type === 'title-slide') {
    const bgImage =
      typeof content.bgImage === 'string'
        ? content.bgImage.trim()
        : '';
    if (!bgImage)
      content.bgImage = pickRandom(TITLE_BG_PRESETS);
  }

  return { id: cryptoUuid(), type, content };
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isIsoString(v) {
  return (
    typeof v === 'string' && !Number.isNaN(Date.parse(v))
  );
}

function isUuid(v) {
  return (
    typeof v === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      v
    )
  );
}

function cryptoUuid() {
  // Browser-safe fallback if crypto.randomUUID isn't available.
  if (globalThis.crypto?.randomUUID)
    return globalThis.crypto.randomUUID();
  // eslint-disable-next-line no-bitwise
  const rnd = (n) => (Math.random() * n) | 0;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(
    /[xy]/g,
    (c) => {
      const r = rnd(16);
      // eslint-disable-next-line no-bitwise
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    }
  );
}
