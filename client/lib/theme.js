function safeThemeId(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'ciiic';
  if (s === 'default') return 'ciiic';
  if (!/^[a-z0-9-]{1,32}$/i.test(s)) return 'ciiic';
  return s.toLowerCase();
}

// Themes are per-presentation; do not treat the app as having a single "active theme".
// We keep a small client-side cache for rendering slide previews, presenter, and follow views.
const themeCache = new Map(); // id -> theme object

export function normalizeThemeId(rawThemeId) {
  return safeThemeId(rawThemeId);
}

export async function loadThemeById(rawThemeId) {
  const id = safeThemeId(rawThemeId);
  if (themeCache.has(id)) return themeCache.get(id);

  let theme = null;
  try {
    const resp = await fetch(`/themes/${encodeURIComponent(id)}.json`, {
      cache: 'no-store',
    });
    if (resp.ok) theme = await resp.json();
  } catch {
    // ignore
  }

  theme = normalizeTheme(theme);
  if (!theme || String(theme.id || '') !== id) {
    // Minimal fallback: ensures renderers can safely read theme.assets and theme.cssVars.
    theme = normalizeTheme({
      id,
      label: id,
      assets: { logo: '/assets/images/logo.svg', logoAlt: 'Logo' },
      cssVars: {},
    });
  }

  themeCache.set(id, theme);
  return theme;
}

export function applyThemeVarsToElement(el, theme) {
  const node = el && el.style ? el : null;
  if (!node) return;
  const vars =
    theme?.cssVars && typeof theme.cssVars === 'object'
      ? theme.cssVars
      : {};
  for (const [k, v] of Object.entries(vars)) {
    if (typeof k !== 'string' || !k.startsWith('--t-')) continue;
    // Defensive: never apply UI variables to slides, even if a theme accidentally contains them.
    if (k.startsWith('--t-ui-')) continue;
    if (v == null) continue;
    node.style.setProperty(k, String(v));
  }
}

function hexToRgb(hex) {
  const s = String(hex || '').trim();
  const m = s.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgba(hex, a) {
  const c = hexToRgb(hex);
  if (!c) return null;
  const alpha = Math.max(0, Math.min(1, Number(a)));
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

function normalizeTheme(theme) {
  if (!theme || typeof theme !== 'object') return theme;
  if (!theme.cssVars || typeof theme.cssVars !== 'object') theme.cssVars = {};
  if (!Array.isArray(theme.hiddenSlideTypes)) theme.hiddenSlideTypes = [];

  // Slide type visibility & theme-specific slide types.
  // Back-compat: `hiddenSlideTypes` is treated as `slideTypes.exclude`.
  theme.slideTypes =
    theme.slideTypes && typeof theme.slideTypes === 'object'
      ? theme.slideTypes
      : {};
  const clean = (arr) =>
    (Array.isArray(arr) ? arr : [])
      .map((x) => (typeof x === 'string' ? x.trim() : ''))
      .filter(Boolean);
  const uniq = (arr) => {
    const out = [];
    const seen = new Set();
    for (const s of clean(arr)) {
      if (seen.has(s)) continue;
      seen.add(s);
      out.push(s);
    }
    return out;
  };
  theme.hiddenSlideTypes = uniq(theme.hiddenSlideTypes);
  theme.slideTypes.exclude = uniq([
    ...(Array.isArray(theme.slideTypes.exclude) ? theme.slideTypes.exclude : []),
    ...theme.hiddenSlideTypes,
  ]);
  theme.slideTypes.include = uniq(theme.slideTypes.include);

  const enabled = !!theme?.gradient?.enabled;
  theme.cssVars['--t-gradient-enabled'] = enabled ? '1' : '0';

  if (enabled && !theme.cssVars['--t-slide-gradient-bg']) {
    const c1 = String(theme.cssVars['--t-quote-author-color'] || '').trim();
    const c2 = String(theme.cssVars['--t-color-accent'] || '').trim();
    const c3 = String(theme.cssVars['--t-slide-bg-mist'] || '').trim();
    const base = '#06090b';
    const r1 = rgba(c1, 1);
    const r1b = rgba(c1, 0.65);
    const r1c = rgba(c1, 0.22);
    const r2 = rgba(c2, 0.95);
    const r2b = rgba(c2, 0.55);
    const r2c = rgba(c2, 0.18);
    const r3 = rgba(c3, 0.75);
    const r3b = rgba(c3, 0.38);
    const r3c = rgba(c3, 0.14);
    if (r1 && r2 && r3) {
      theme.cssVars['--t-slide-gradient-bg'] = [
        `radial-gradient(circle at var(--g1x) var(--g1y), ${r1} 0%, ${r1b} 18%, ${r1c} 42%, rgba(0,0,0,0) 72%)`,
        `radial-gradient(circle at var(--g2x) var(--g2y), ${r2} 0%, ${r2b} 22%, ${r2c} 48%, rgba(0,0,0,0) 78%)`,
        `radial-gradient(circle at var(--g3x) var(--g3y), ${r3} 0%, ${r3b} 26%, ${r3c} 52%, rgba(0,0,0,0) 82%)`,
        base,
      ].join(', ');
    }
  }

  if (!enabled) {
    if (!theme.cssVars['--t-chapter-text-color'])
      theme.cssVars['--t-chapter-text-color'] = 'var(--t-color-text, #0b0b0b)';
    if (!theme.cssVars['--t-quote-text-color'])
      theme.cssVars['--t-quote-text-color'] = 'var(--t-color-text, #0b0b0b)';
  } else {
    if (!theme.cssVars['--t-chapter-text-color'])
      theme.cssVars['--t-chapter-text-color'] = '#ffffff';
  }

  // Theme-wide light/dark text tokens (for auto-contrast).
  const lightText = String(theme.textColorLight || '#ffffff').trim() || '#ffffff';
  const darkText = String(theme.textColorDark || '#212121').trim() || '#212121';
  theme.cssVars['--t-text-color-light'] = lightText;
  theme.cssVars['--t-text-color-dark'] = darkText;

  // Accent contrast token.
  const accentHex = String(theme.cssVars['--t-color-accent'] || '').trim();
  const accentContrast = pickTextColorForBg(accentHex, {
    light: lightText,
    dark: darkText,
  });
  theme.cssVars['--t-color-accent-contrast'] = accentContrast;

  // Icon card grid defaults.
  theme.cssVars['--t-icon-card-grid-text-color'] = enabled
    ? '#ffffff'
    : String(theme.cssVars['--t-color-text'] || '#0b0b0b');
  theme.cssVars['--t-icon-card-grid-subtitle-color'] = enabled
    ? 'rgba(255, 255, 255, 0.82)'
    : String(
        theme.cssVars['--t-color-text-muted'] ||
          'rgba(11, 11, 11, 0.65)'
      );

  // Icon-card-grid (Iconen kaarten) icon block:
  // Theme can override via `--t-icon-card-grid-icon-bg`. If not set, prefer the theme's
  // bright slide "lime" when it's a real color (and not white), otherwise fall back to accent.
  if (!theme.cssVars['--t-icon-card-grid-icon-bg']) {
    const limeHex = String(theme.cssVars['--t-slide-bg-lime'] || '').trim();
    const accentHex2 = String(theme.cssVars['--t-color-accent'] || '#385c5c').trim();
    const limeLower = limeHex.toLowerCase();
    const useLime =
      !!hexToRgb(limeHex) && limeLower !== '#fff' && limeLower !== '#ffffff';
    theme.cssVars['--t-icon-card-grid-icon-bg'] = useLime ? limeHex : accentHex2;
  }

  const iconBgHex = String(theme.cssVars['--t-icon-card-grid-icon-bg'] || '').trim();
  const iconFg = pickTextColorForBg(iconBgHex, {
    light: lightText,
    dark: darkText,
  });
  theme.cssVars['--t-icon-card-grid-icon-fg'] = iconFg;
  // Best-effort: recolor monochrome SVG <img> icons on icon-block backgrounds.
  theme.cssVars['--t-icon-card-grid-icon-filter'] =
    iconFg === lightText ? 'brightness(0) invert(1)' : 'none';

  return theme;
}

function pickTextColorForBg(bgHex, { light = '#ffffff', dark = '#212121' } = {}) {
  const rgb = hexToRgb(bgHex);
  if (!rgb) return dark;
  const lum = relLuminance(rgb);
  return lum < 0.5 ? light : dark;
}

function relLuminance({ r, g, b }) {
  const toLin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const R = toLin(r);
  const G = toLin(g);
  const B = toLin(b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}


