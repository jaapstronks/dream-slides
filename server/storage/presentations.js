import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  newPresentation,
  SLIDE_TYPES,
  validatePresentation,
} from '../../shared/slide-schemas.js';

const SUPPORTED_LANGS = ['nl', 'en-GB'];

function translateKeysForSlideType(type) {
  const def = SLIDE_TYPES?.[type];
  if (!def || !Array.isArray(def.fields)) return [];
  return def.fields
    .filter(
      (f) =>
        f && (f.type === 'string' || f.type === 'markdown')
    )
    .map((f) => f.key)
    .filter((k) => typeof k === 'string' && k.trim());
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function pickVersion(pres, lang) {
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
    title:
      typeof pres?.title === 'string' ? pres.title : '',
    slides: Array.isArray(pres?.slides) ? pres.slides : [],
  };
}

function buildSlideIndex(slides) {
  const arr = Array.isArray(slides) ? slides : [];
  const byId = new Map();
  for (let i = 0; i < arr.length; i += 1) {
    const s = arr[i];
    if (
      s &&
      typeof s === 'object' &&
      typeof s.id === 'string' &&
      s.id
    )
      byId.set(s.id, s);
  }
  return { arr, byId };
}

function computeMissingCount({ source, target } = {}) {
  let count = 0;
  if (
    isNonEmptyString(source?.title) &&
    !isNonEmptyString(target?.title)
  )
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
      s.content && typeof s.content === 'object'
        ? s.content
        : {};
    const t =
      (typeof s.id === 'string' &&
        s.id &&
        tgtIdx.byId.get(s.id)) ||
      tgtIdx.arr[i] ||
      null;
    const tgtContent =
      t?.content && typeof t.content === 'object'
        ? t.content
        : {};

    for (const k of keys) {
      const sv = srcContent[k];
      const tv = tgtContent[k];
      if (isNonEmptyString(sv) && !isNonEmptyString(tv))
        count += 1;
    }
  }
  return count;
}

function otherLang(lang) {
  return lang === 'en-GB' ? 'nl' : 'en-GB';
}

function normalizeLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

function ensureFollowInviteSlide(
  slides,
  { presentationId, sourceLang } = {}
) {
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

  const existingIdx = arr.findIndex(
    (s) => s?.type === 'follow-invite-slide'
  );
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
  s.content =
    s.content && typeof s.content === 'object'
      ? s.content
      : {};
  s.content.presentationId = presId;
  s.content.sourceLang = src;
  s.content.targetLang = target;
  if (typeof s.content.enabled !== 'boolean')
    s.content.enabled = true;
  return arr;
}

function normalizeSlides(slides) {
  if (!Array.isArray(slides)) return [];
  return slides.map((s) => ({
    ...s,
    id:
      typeof s?.id === 'string' && s.id
        ? s.id
        : crypto.randomUUID(),
    content:
      s?.type === 'poll-slide'
        ? {
            ...(s?.content && typeof s.content === 'object'
              ? s.content
              : {}),
            pollId:
              typeof s?.content?.pollId === 'string' &&
              s.content.pollId.trim()
                ? s.content.pollId.trim()
                : crypto.randomUUID(),
          }
        : s?.content,
  }));
}

function missingTranslationCount(fromVer, toVer) {
  const srcTitle =
    typeof fromVer?.title === 'string' ? fromVer.title : '';
  const tgtTitle =
    typeof toVer?.title === 'string' ? toVer.title : '';
  let missing = 0;
  if (srcTitle.trim() && !tgtTitle.trim()) missing += 1;

  const srcSlides = Array.isArray(fromVer?.slides)
    ? fromVer.slides
    : [];
  const tgtSlides = Array.isArray(toVer?.slides)
    ? toVer.slides
    : [];
  const tgtById = new Map(
    tgtSlides
      .filter(
        (s) =>
          s &&
          typeof s === 'object' &&
          typeof s.id === 'string'
      )
      .map((s) => [s.id, s])
  );

  for (const src of srcSlides) {
    if (!src || typeof src !== 'object') continue;
    const srcId = typeof src.id === 'string' ? src.id : '';
    const tgt = srcId ? tgtById.get(srcId) : null;
    const srcContent =
      src?.content && typeof src.content === 'object'
        ? src.content
        : {};
    const tgtContent =
      tgt?.content && typeof tgt.content === 'object'
        ? tgt.content
        : {};
    const keys = translateKeysForSlideType(src?.type);
    for (const k of keys) {
      const a = srcContent?.[k];
      const b = tgtContent?.[k];
      if (typeof a === 'string' && a.trim()) {
        if (!(typeof b === 'string' && b.trim()))
          missing += 1;
      }
    }
  }

  return missing;
}

function normalizeI18n(pres) {
  if (!pres || typeof pres !== 'object') return;
  const raw = pres.i18n;
  if (!raw || typeof raw !== 'object') return;

  const i18n = raw;
  const versionsIn =
    i18n.versions && typeof i18n.versions === 'object'
      ? i18n.versions
      : {};
  i18n.versions = versionsIn;

  const cleanLang = (v) =>
    v === 'nl' || v === 'en-GB' ? v : null;
  const dominant =
    cleanLang(i18n.dominant) ||
    (versionsIn.nl
      ? 'nl'
      : versionsIn['en-GB']
      ? 'en-GB'
      : 'nl');
  const active = cleanLang(i18n.active) || null;

  i18n.dominant = dominant;
  if (active) i18n.active = active;

  // Ensure the active language (if present) gets updated from the top-level fields.
  // This lets the editor POST/PUT the "currently edited" language in pres.title/slides
  // while the server keeps top-level synced with the dominant language for compatibility.
  if (active) {
    i18n.versions[active] = {
      title:
        typeof pres.title === 'string' ? pres.title : '',
      slides: Array.isArray(pres.slides) ? pres.slides : [],
    };
  }

  // Backfill dominant version if missing.
  if (!i18n.versions[dominant]) {
    i18n.versions[dominant] = {
      title:
        typeof pres.title === 'string' ? pres.title : '',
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
      missingNlToEnGb:
        nl && en ? missingTranslationCount(nl, en) : null,
      missingEnGbToNl:
        en && nl ? missingTranslationCount(en, nl) : null,
    };
    progress.hasIncomplete =
      (typeof progress.missingNlToEnGb === 'number' &&
        progress.missingNlToEnGb > 0) ||
      (typeof progress.missingEnGbToNl === 'number' &&
        progress.missingEnGbToNl > 0);
    i18n.progress = progress;
  } catch {
    // ignore
  }

  // Always keep top-level title/slides aligned to the dominant language version.
  const dv = i18n.versions[dominant];
  if (dv && typeof dv === 'object') {
    pres.title =
      typeof dv.title === 'string' ? dv.title : pres.title;
    pres.slides = Array.isArray(dv.slides)
      ? dv.slides
      : pres.slides;
  }
}

function presDir(repoRoot) {
  return path.join(
    repoRoot,
    'server',
    'data',
    'presentations'
  );
}

function presPath(repoRoot, id) {
  return path.join(presDir(repoRoot), `${id}.json`);
}

async function readJsonIfExists(p) {
  try {
    const raw = await fs.readFile(p, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function listPresentations(repoRoot) {
  const dir = presDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  const out = [];
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const full = path.join(dir, f);
    const pres = await readJsonIfExists(full);
    if (!pres) continue;
    const dominant =
      pres?.i18n?.dominant === 'en-GB'
        ? 'en-GB'
        : pres?.i18n?.dominant === 'nl'
        ? 'nl'
        : null;
    const dTitle =
      dominant &&
      pres?.i18n?.versions &&
      typeof pres.i18n.versions === 'object' &&
      pres.i18n.versions?.[dominant] &&
      typeof pres.i18n.versions[dominant] === 'object' &&
      typeof pres.i18n.versions[dominant].title === 'string'
        ? pres.i18n.versions[dominant].title
        : pres.title;
    const dSlides =
      dominant &&
      pres?.i18n?.versions &&
      typeof pres.i18n.versions === 'object' &&
      Array.isArray(pres.i18n.versions?.[dominant]?.slides)
        ? pres.i18n.versions[dominant].slides
        : pres.slides;
    const first = dSlides?.[0];
    out.push({
      id: pres.id,
      title: dTitle,
      modified: pres.modified,
      created: pres.created,
      theme: pres.theme,
      ownerEmail: pres.ownerEmail || null,
      i18n:
        pres?.i18n && typeof pres.i18n === 'object'
          ? {
              dominant: dominant,
              hasNl: !!pres.i18n?.versions?.nl,
              hasEnGb: !!pres.i18n?.versions?.['en-GB'],
              otherLang:
                dominant === 'nl'
                  ? 'en-GB'
                  : dominant === 'en-GB'
                  ? 'nl'
                  : null,
              otherMissingCount: (() => {
                if (
                  dominant !== 'nl' &&
                  dominant !== 'en-GB'
                )
                  return null;
                const other = otherLang(dominant);
                const hasOther =
                  !!pres.i18n?.versions?.[other];
                if (!hasOther) return null;
                const src = pickVersion(pres, dominant);
                const tgt = pickVersion(pres, other);
                return computeMissingCount({
                  source: src,
                  target: tgt,
                });
              })(),
            }
          : null,
      // Used by the overview page to render a thumbnail preview without extra requests.
      firstSlide:
        first && typeof first === 'object'
          ? {
              id: first.id,
              type: first.type,
              content: first.content || {},
            }
          : null,
    });
  }
  out.sort((a, b) =>
    String(b.modified).localeCompare(String(a.modified))
  );
  return out;
}

export async function getPresentation(repoRoot, id) {
  return await readJsonIfExists(presPath(repoRoot, id));
}

export async function createPresentation(repoRoot, body) {
  const title =
    typeof body?.title === 'string' && body.title.trim()
      ? body.title.trim()
      : 'Naamloze presentatie';
  const initialLang =
    body?.lang === 'nl' || body?.lang === 'en-GB'
      ? body.lang
      : 'nl';
  const pres = newPresentation({
    title,
    theme: body?.theme || 'default',
  });

  // New presentation UX: make the first title slide read naturally.
  // Keep the presentation title itself as the concise name, but use a friendlier
  // slide title like "Presentatie over <name>" / "Presentation about <name>".
  try {
    const s0 = Array.isArray(pres.slides)
      ? pres.slides[0]
      : null;
    if (s0?.type === 'title-slide') {
      s0.content =
        s0.content && typeof s0.content === 'object'
          ? s0.content
          : {};
      const prefix =
        initialLang === 'en-GB'
          ? 'Presentation about '
          : 'Presentatie over ';
      const wanted = `${prefix}${title}`;
      // Respect schema max length (120) with a conservative trim.
      s0.content.title =
        wanted.length > 120
          ? wanted.slice(0, 117).trimEnd() + '…'
          : wanted;
    }
  } catch {
    // ignore
  }
  if (
    typeof body?.ownerEmail === 'string' &&
    body.ownerEmail.trim()
  )
    pres.ownerEmail = body.ownerEmail.trim().toLowerCase();

  // Ensure new presentations immediately include i18n scaffolding + follow-invite slide.
  pres.i18n = {
    dominant: initialLang,
    active: initialLang,
    versions: {
      [initialLang]: {
        title: pres.title,
        slides: pres.slides,
      },
    },
  };
  normalizeI18n(pres);
  await writePresentation(repoRoot, pres);
  return pres;
}

export async function updatePresentation(
  repoRoot,
  id,
  body
) {
  const existing = await getPresentation(repoRoot, id);
  if (!existing) return null;

  // We accept the full document from client, but enforce id + timestamps server-side.
  const now = new Date().toISOString();
  const candidate = {
    ...body,
    id: existing.id,
    created: existing.created,
    modified: now,
    ownerEmail: existing.ownerEmail || null,
    // Themes are chosen at creation/import time and are not user-switchable.
    // Keep the existing theme locked to avoid environment-wide or accidental theme switching.
    theme: existing.theme,
  };

  // Normalize slides and i18n versions (if present).
  candidate.slides = normalizeSlides(candidate.slides);
  normalizeI18n(candidate);

  const v = validatePresentation(candidate);
  if (!v.ok) {
    const err = new Error(
      `Validation failed: ${v.errors.join('; ')}`
    );
    err.statusCode = 400;
    throw err;
  }

  await writePresentation(repoRoot, candidate);
  return candidate;
}

export async function deletePresentation(repoRoot, id) {
  try {
    await fs.unlink(presPath(repoRoot, id));
    return true;
  } catch {
    return false;
  }
}

async function writePresentation(repoRoot, pres) {
  const dir = presDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(
    dir,
    `${pres.id}.${crypto.randomUUID()}.tmp`
  );
  await fs.writeFile(
    tmp,
    JSON.stringify(pres, null, 2),
    'utf8'
  );
  await fs.rename(tmp, presPath(repoRoot, pres.id));
}
