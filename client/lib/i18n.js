export function normalizeLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

export function otherLang(lang) {
  return lang === 'en-GB' ? 'nl' : 'en-GB';
}

export function hasLangVersion(pres, lang) {
  const l = normalizeLang(lang);
  if (!l) return false;
  return !!(
    pres?.i18n?.versions &&
    typeof pres.i18n.versions === 'object' &&
    pres.i18n.versions?.[l]
  );
}

export const LS_LANG_MODE = 'app.langMode';

export function readLangMode() {
  try {
    return normalizeLang(localStorage.getItem(LS_LANG_MODE)) || 'nl';
  } catch {
    return 'nl';
  }
}

export function writeLangMode(lang) {
  const l = normalizeLang(lang);
  if (!l) return;
  try {
    localStorage.setItem(LS_LANG_MODE, l);
  } catch {
    // ignore
  }
}








