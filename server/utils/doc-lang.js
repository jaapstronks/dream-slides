export function normalizeDocLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

// Resolve the language used for the HTML document (`<html lang="...">`).
// Preference order:
// - explicit deck-level `pres.lang`
// - i18n active/dominant (if present)
// - legacy heuristic based on slide-level `content.lang` (some older slide types use 'en'/'nl')
// - fallback: 'nl'
export function resolveDocLangFromPresentation(pres) {
  const direct = normalizeDocLang(pres?.lang);
  if (direct) return direct;

  const a = normalizeDocLang(pres?.i18n?.active);
  if (a) return a;
  const d = normalizeDocLang(pres?.i18n?.dominant);
  if (d) return d;

  const slides = Array.isArray(pres?.slides) ? pres.slides : [];
  for (const s of slides) {
    const v = s?.content?.lang;
    if (v === 'nl') return 'nl';
    if (v === 'en') return 'en-GB';
  }

  return 'nl';
}


