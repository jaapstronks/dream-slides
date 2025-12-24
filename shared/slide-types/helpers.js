// Shared helpers used by slide type registry + renderers.

export function esc(s) {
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

export function pickAltText({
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

export const TITLE_BG_PRESETS = [
  '/assets/images/backgrounds/backgroundpic-1.jpg',
  '/assets/images/backgrounds/backgroundpic-2.jpeg',
  '/assets/images/backgrounds/backgroundpic-3.jpeg',
  '/assets/images/backgrounds/backgroundpic-4.jpeg',
  '/assets/images/backgrounds/backgroundpic-5.jpeg',
  '/assets/images/backgrounds/backgroundpic-6.jpeg',
];

export function pickRandom(arr) {
  const a = Array.isArray(arr) ? arr : [];
  if (!a.length) return '';
  return a[Math.floor(Math.random() * a.length)];
}

export function normalizeUrl(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  // Allow protocol-relative URLs too (//...)
  if (/^https?:\/\//i.test(t) || t.startsWith('//')) return t;
  return t;
}

function looksLikeUuid(s) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(s || '').trim()
  );
}

export function youtubeEmbedUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').trim();
      if (!id) return '';
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
        id
      )}?rel=0&modestbranding=1`;
    }
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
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

export function vimeoEmbedUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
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
      return `https://player.vimeo.com/video/${encodeURIComponent(id)}`;
    }
  } catch {
    // ignore
  }
  return '';
}

export function appendQuery(url, params) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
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
          `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`
      )
      .join('&');
    if (!qs) return raw;
    return raw.includes('?') ? `${raw}&${qs}` : `${raw}?${qs}`;
  }
}

export function bunnyEmbedUrlFromInput(input, { libraryId = '366590' } = {}) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  // If user pasted the Bunny "play" URL, convert it to an embed URL.
  // Example: https://iframe.mediadelivery.net/play/366590/<uuid>
  if (/iframe\.mediadelivery\.net\/play\//i.test(raw)) {
    try {
      const u = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
      const m = u.pathname.match(/\/play\/(\d+)\/([0-9a-f-]{36})/i);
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

export const BUNNY_PLAYER_COLORS = {
  // Brand palette (hex without #) for Bunny Stream embeds.
  primaryColor: 'dbff00',
  controlsColor: 'dbff00',
  accentColor: '375c5d',
};

export function curlyQuote(raw) {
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

export function bgClass(bg) {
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

export function gradientVarsForSlide(slideId, salt) {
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

export function styleAttrFromVars(vars) {
  if (!vars) return '';
  const parts = Object.entries(vars).map(([k, v]) => `${k}:${v}`);
  return ` style="${parts.join(';')}"`;
}

function clampNumber(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function normalizePct01to100(raw) {
  // Accept numbers or numeric strings; return integer 0..100 or null.
  if (raw == null) return null;
  if (typeof raw === 'string' && !raw.trim()) return null;
  const n = Number(raw);
  if (Number.isNaN(n)) return null;
  return Math.round(clampNumber(n, 0, 100));
}

export function objectPositionStyleAttrFromFocus({ focusX, focusY } = {}) {
  const x = normalizePct01to100(focusX);
  const y = normalizePct01to100(focusY);
  if (x == null && y == null) return '';
  const xx = x == null ? 50 : x;
  const yy = y == null ? 50 : y;
  return styleAttrFromVars({
    'object-position': `${xx}% ${yy}%`,
  });
}

export function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

export function isIsoString(v) {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

export function isUuid(v) {
  return (
    typeof v === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      v
    )
  );
}

export function cryptoUuid() {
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













