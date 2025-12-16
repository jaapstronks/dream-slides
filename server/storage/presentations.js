import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  newPresentation,
  validatePresentation,
} from '../../shared/slide-schemas.js';

const SUPPORTED_LANGS = ['nl', 'en-GB'];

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
            ...(s?.content && typeof s.content === 'object' ? s.content : {}),
            pollId:
              typeof s?.content?.pollId === 'string' && s.content.pollId.trim()
                ? s.content.pollId.trim()
                : crypto.randomUUID(),
          }
        : s?.content,
  }));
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
    (versionsIn.nl ? 'nl' : versionsIn['en-GB'] ? 'en-GB' : 'nl');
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
  }

  // Always keep top-level title/slides aligned to the dominant language version.
  const dv = i18n.versions[dominant];
  if (dv && typeof dv === 'object') {
    pres.title = typeof dv.title === 'string' ? dv.title : pres.title;
    pres.slides = Array.isArray(dv.slides) ? dv.slides : pres.slides;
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
  const pres = newPresentation({
    title,
    theme: body?.theme || 'default',
  });
  if (
    typeof body?.ownerEmail === 'string' &&
    body.ownerEmail.trim()
  )
    pres.ownerEmail = body.ownerEmail.trim().toLowerCase();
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
