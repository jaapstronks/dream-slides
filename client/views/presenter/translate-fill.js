export function ensureOtherLanguageFollowAlong({
  api,
  presentationId,
  pres,
  activeLang,
  translatePill,
} = {}) {
  try {
    if (!translatePill) return;
    const srcLang =
      activeLang ||
      (pres?.i18n?.active === 'nl' || pres?.i18n?.active === 'en-GB'
        ? pres.i18n.active
        : pres?.i18n?.dominant === 'nl' || pres?.i18n?.dominant === 'en-GB'
        ? pres.i18n.dominant
        : null) ||
      null;
    const other =
      srcLang === 'en-GB' ? 'nl' : srcLang === 'nl' ? 'en-GB' : null;
    const prog =
      pres?.i18n?.progress && typeof pres.i18n.progress === 'object'
        ? pres.i18n.progress
        : null;
    const missing =
      other === 'en-GB'
        ? prog?.missingNlToEnGb
        : other === 'nl'
        ? prog?.missingEnGbToNl
        : null;
    const hasOther =
      !!other &&
      pres?.i18n?.versions &&
      typeof pres.i18n.versions === 'object' &&
      !!pres.i18n.versions?.[other];
    const needs =
      !!other && (!hasOther || (typeof missing === 'number' && missing > 0));
    if (needs && srcLang) {
      translatePill.hidden = false;
      translatePill.textContent =
        other === 'nl' ? 'Vertalen (NL)…' : 'Translating (EN)…';
      api(`/api/presentations/${presentationId}/translate`, {
        method: 'POST',
        body: JSON.stringify({
          from: srcLang,
          to: other,
          fillMissing: true,
          overwrite: false,
        }),
      })
        .then((resp) => {
          const updated = resp?.presentation;
          if (updated?.i18n) pres.i18n = updated.i18n;
          translatePill.textContent = other === 'nl' ? 'NL klaar' : 'EN ready';
          setTimeout(() => {
            translatePill.hidden = true;
          }, 1400);
        })
        .catch(() => {
          translatePill.hidden = true;
        });
    }
  } catch {
    // ignore
  }
}


