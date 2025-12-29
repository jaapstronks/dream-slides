function cleanStr(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function uniqStrings(arr) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(arr) ? arr : []) {
    const s = cleanStr(raw);
    if (!s) continue;
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

export function getThemeSlideTypeConfig(theme) {
  const hidden = uniqStrings(theme?.hiddenSlideTypes);
  const st = theme?.slideTypes && typeof theme.slideTypes === 'object' ? theme.slideTypes : {};
  const exclude = uniqStrings([...(Array.isArray(st.exclude) ? st.exclude : []), ...hidden]);
  const include = uniqStrings(st.include);
  return {
    exclude: new Set(exclude),
    include: new Set(include),
  };
}

export function isInsertableSlideType({ type, def, theme } = {}) {
  const t = cleanStr(type);
  if (!t) return false;
  if (t === 'follow-invite-slide') return false;
  if (!def || typeof def !== 'object') return false;

  const { exclude, include } = getThemeSlideTypeConfig(theme);
  if (exclude.has(t)) return false;

  // Theme-specific slide types are opt-in via theme.slideTypes.include.
  // (Universal slide types have no `themeId` and are available by default.)
  const themeId = cleanStr(def?.themeId);
  if (themeId) {
    const activeThemeId = cleanStr(theme?.id);
    if (themeId !== activeThemeId) return false;
    if (!include.has(t)) return false;
  }

  return true;
}








