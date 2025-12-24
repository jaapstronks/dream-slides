import crypto from 'node:crypto';
import { SLIDE_TYPES } from '../../../shared/slide-schemas.js';
import { normalizeSlides } from './slides.js';

export const SUPPORTED_LANGS = ['nl', 'en-GB'];

export function translateKeysForSlideType(type) {
  const def = SLIDE_TYPES?.[type];
  if (!def || !Array.isArray(def.fields)) return [];
  return def.fields
    .filter((f) => f && (f.type === 'string' || f.type === 'markdown'))
    .map((f) => f.key)
    .filter((k) => typeof k === 'string' && k.trim());
}

export function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

export function normalizeLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

export function otherLang(lang) {
  return lang === 'en-GB' ? 'nl' : 'en-GB';
}

export function pickVersion(pres, lang) {
  const l = normalizeLang(lang);
  if (
    l &&
    pres?.i18n?.versions &&
    typeof pres.i18n.versions === 'object' &&
    pres.i18n.versions?.[l]
  ) {
    const v = pres.i18n.versions[l];
    return {
      title: typeof v?.title === 'string' ? v.title : '',
      slides: Array.isArray(v?.slides) ? v.slides : [],
    };
  }
  return {
    title: typeof pres?.title === 'string' ? pres.title : '',
    slides: Array.isArray(pres?.slides) ? pres.slides : [],
  };
}

function buildSlideIndex(slides) {
  const arr = Array.isArray(slides) ? slides : [];
  const byId = new Map();
  for (let i = 0; i < arr.length; i += 1) {
    const s = arr[i];
    if (s && typeof s === 'object' && typeof s.id === 'string' && s.id)
      byId.set(s.id, s);
  }
  return { arr, byId };
}

export function computeMissingCount({ source, target } = {}) {
  let count = 0;
  if (isNonEmptyString(source?.title) && !isNonEmptyString(target?.title))
    count += 1;

  const srcIdx = buildSlideIndex(source?.slides);
  const tgtIdx = buildSlideIndex(target?.slides);
  for (let i = 0; i < srcIdx.arr.length; i += 1) {
    const s = srcIdx.arr[i];
    if (!s || typeof s !== 'object') continue;
    const type = typeof s.type === 'string' ? s.type : '';
    const keys = translateKeysForSlideType(type);
    if (!keys.length) continue;

    const srcContent =
      s.content && typeof s.content === 'object' ? s.content : {};
    const t =
      (typeof s.id === 'string' && s.id && tgtIdx.byId.get(s.id)) ||
      tgtIdx.arr[i] ||
      null;
    const tgtContent =
      t?.content && typeof t.content === 'object' ? t.content : {};

    for (const k of keys) {
      const sv = srcContent[k];
      const tv = tgtContent[k];
      if (isNonEmptyString(sv) && !isNonEmptyString(tv)) count += 1;
    }
  }
  return count;
}

export function ensureFollowInviteSlide(slides, { presentationId, sourceLang } = {}) {
  const arr = Array.isArray(slides) ? slides : [];
  const presId = String(presentationId || '').trim();
  const src = normalizeLang(sourceLang) || 'nl';
  const target = otherLang(src);

  // Must exist directly after the title slide if possible.
  const desiredIdx = arr.length ? 1 : 0;

  const makeSlide = () => ({
    id: crypto.randomUUID(),
    type: 'follow-invite-slide',
    content: {
      presentationId: presId,
      sourceLang: src,
      targetLang: target,
      enabled: true,
    },
    notes: '',
  });

  const existingIdx = arr.findIndex((s) => s?.type === 'follow-invite-slide');
  if (existingIdx < 0) {
    // Insert after first slide (typically title-slide).
    arr.splice(desiredIdx, 0, makeSlide());
    return arr;
  }

  // Keep it near the front (index 1) for predictable UX.
  if (existingIdx !== desiredIdx) {
    const [s] = arr.splice(existingIdx, 1);
    arr.splice(desiredIdx, 0, s);
  }

  // Ensure content stays correct.
  const s = arr[desiredIdx];
  s.content = s.content && typeof s.content === 'object' ? s.content : {};
  s.content.presentationId = presId;
  s.content.sourceLang = src;
  s.content.targetLang = target;
  if (typeof s.content.enabled !== 'boolean') s.content.enabled = true;
  return arr;
}

export function missingTranslationCount(fromVer, toVer) {
  const srcTitle = typeof fromVer?.title === 'string' ? fromVer.title : '';
  const tgtTitle = typeof toVer?.title === 'string' ? toVer.title : '';
  let missing = 0;
  if (srcTitle.trim() && !tgtTitle.trim()) missing += 1;

  const srcSlides = Array.isArray(fromVer?.slides) ? fromVer.slides : [];
  const tgtSlides = Array.isArray(toVer?.slides) ? toVer.slides : [];
  const tgtById = new Map(
    tgtSlides
      .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
      .map((s) => [s.id, s])
  );

  for (const src of srcSlides) {
    if (!src || typeof src !== 'object') continue;
    const srcId = typeof src.id === 'string' ? src.id : '';
    const tgt = srcId ? tgtById.get(srcId) : null;
    const srcContent =
      src?.content && typeof src.content === 'object' ? src.content : {};
    const tgtContent =
      tgt?.content && typeof tgt.content === 'object' ? tgt.content : {};
    const keys = translateKeysForSlideType(src?.type);
    for (const k of keys) {
      const a = srcContent?.[k];
      const b = tgtContent?.[k];
      if (typeof a === 'string' && a.trim()) {
        if (!(typeof b === 'string' && b.trim())) missing += 1;
      }
    }
  }

  return missing;
}

export function normalizeI18n(pres) {
  if (!pres || typeof pres !== 'object') return;
  const raw = pres.i18n;
  if (!raw || typeof raw !== 'object') return;

  const i18n = raw;
  const versionsIn =
    i18n.versions && typeof i18n.versions === 'object' ? i18n.versions : {};
  i18n.versions = versionsIn;

  const cleanLang = (v) => (v === 'nl' || v === 'en-GB' ? v : null);
  const dominant =
    cleanLang(i18n.dominant) ||
    (versionsIn.nl ? 'nl' : versionsIn['en-GB'] ? 'en-GB' : 'nl');
  const active = cleanLang(i18n.active) || null;

  i18n.dominant = dominant;
  if (active) i18n.active = active;

  // Keep a deck-level language hint for exports/public HTML.
  // Only set when missing/invalid so user overrides are respected.
  if (!normalizeLang(pres.lang)) pres.lang = dominant;

  // Ensure the active language (if present) gets updated from the top-level fields.
  // This lets the editor POST/PUT the "currently edited" language in pres.title/slides
  // while the server keeps top-level synced with the dominant language for compatibility.
  if (active) {
    i18n.versions[active] = {
      title: typeof pres.title === 'string' ? pres.title : '',
      slides: Array.isArray(pres.slides) ? pres.slides : [],
    };
  }

  // Backfill dominant version if missing.
  if (!i18n.versions[dominant]) {
    i18n.versions[dominant] = {
      title: typeof pres.title === 'string' ? pres.title : '',
      slides: Array.isArray(pres.slides) ? pres.slides : [],
    };
  }

  // Normalize all known language versions.
  for (const lang of SUPPORTED_LANGS) {
    const v = i18n.versions?.[lang];
    if (!v || typeof v !== 'object') continue;
    v.title = typeof v.title === 'string' ? v.title : '';
    v.slides = normalizeSlides(v.slides);
    // Ensure the follow-invite slide exists in this version and points to the OTHER language.
    v.slides = ensureFollowInviteSlide(v.slides, {
      presentationId: pres.id,
      sourceLang: lang,
    });
  }

  // Track missing translation fields (computed, lightweight).
  // This is informational only and is recomputed whenever the presentation is saved/translated.
  try {
    const nowIso = new Date().toISOString();
    const nl = i18n.versions?.nl;
    const en = i18n.versions?.['en-GB'];
    const progress = {
      updatedAt: nowIso,
      missingNlToEnGb: nl && en ? missingTranslationCount(nl, en) : null,
      missingEnGbToNl: en && nl ? missingTranslationCount(en, nl) : null,
    };
    progress.hasIncomplete =
      (typeof progress.missingNlToEnGb === 'number' && progress.missingNlToEnGb > 0) ||
      (typeof progress.missingEnGbToNl === 'number' && progress.missingEnGbToNl > 0);
    i18n.progress = progress;
  } catch {
    // ignore
  }

  // Always keep top-level title/slides aligned to the dominant language version.
  const dv = i18n.versions[dominant];
  if (dv && typeof dv === 'object') {
    pres.title = typeof dv.title === 'string' ? dv.title : pres.title;
    pres.slides = Array.isArray(dv.slides) ? dv.slides : pres.slides;
  }
}







