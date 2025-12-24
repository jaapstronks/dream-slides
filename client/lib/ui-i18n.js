// UI i18n (application chrome / screens)
// - Default language is English (strings live in code as fallbacks).
// - Non-English translations live in /client/i18n/<locale>.json
//
// Conventions:
// - Use stable keys: t('settings.title', 'Settings')
// - Keep fallbacks in English.
// - Use simple {var} interpolation: t('list.count', '{count} presentations', { count })

const LS_UI_LOCALE = 'ps-ui-locale';
const DEFAULT_LOCALE = 'en';

let currentLocale = DEFAULT_LOCALE;
let dict = Object.create(null);
let dictLoadedFor = null;
let manifestCache = null;

export function normalizeUiLocale(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  // Conservative, safe subset of BCP-47-like tags to avoid path traversal and surprises.
  // Examples: en, nl, en-GB, pt-BR, zh-Hant
  if (!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(s)) return null;
  return s;
}

export function getUiLocale() {
  return currentLocale;
}

export function defaultUiLocale() {
  return DEFAULT_LOCALE;
}

export function readUiLocale() {
  try {
    const raw = localStorage.getItem(LS_UI_LOCALE);
    return normalizeUiLocale(raw) || DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function writeUiLocale(locale) {
  const l = normalizeUiLocale(locale);
  if (!l) return;
  try {
    localStorage.setItem(LS_UI_LOCALE, l);
  } catch {
    // ignore
  }
}

function interpolate(str, vars) {
  if (!vars || typeof vars !== 'object') return str;
  return String(str).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, name) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) return m;
    return String(vars[name]);
  });
}

export function t(key, fallback, vars) {
  const k = String(key || '').trim();
  if (!k) return '';
  const has = dict && typeof dict === 'object' && typeof dict[k] === 'string';
  const raw = has
    ? dict[k]
    : typeof fallback === 'string'
      ? fallback
      : k;
  return interpolate(raw, vars);
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return res.json();
}

export async function fetchUiLocaleManifest() {
  if (manifestCache) return manifestCache;
  try {
    const data = await fetchJson('/client/i18n/manifest.json');
    manifestCache = data && typeof data === 'object' ? data : {};
    return manifestCache;
  } catch {
    manifestCache = {};
    return manifestCache;
  }
}

export async function setUiLocale(locale, { persist = true } = {}) {
  const next = normalizeUiLocale(locale) || DEFAULT_LOCALE;
  if (persist) writeUiLocale(next);
  const prev = currentLocale;
  currentLocale = next;

  try {
    document.documentElement.lang = next;
  } catch {
    // ignore
  }

  // If nothing changes and we've already loaded this locale, avoid churn and rerender loops.
  if (prev === next && dictLoadedFor === next) return;

  // Always attempt to load a dictionary (including en) so translators can keep
  // all UI strings in one place if they want.
  try {
    const data = await fetchJson(`/client/i18n/${encodeURIComponent(next)}.json`);
    dict =
      data && typeof data === 'object' && !Array.isArray(data)
        ? data
        : Object.create(null);
  } catch {
    dict = Object.create(null);
  }
  dictLoadedFor = next;

  try {
    // Only notify when the locale changes; otherwise we risk render loops.
    if (prev !== next) {
      window.dispatchEvent(
        new CustomEvent('ui-locale-changed', { detail: { locale: next } })
      );
    }
  } catch {
    // ignore
  }
}


