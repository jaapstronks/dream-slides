import {
  newPresentation,
  validatePresentation,
} from '../../../shared/slide-schemas.js';
import { normalizeSlides } from './slides.js';
import { normalizeI18n } from './i18n.js';
import {
  deletePresentationFile,
  readPresentation,
  writePresentation,
} from './io.js';

export async function getPresentation(repoRoot, id) {
  return await readPresentation(repoRoot, id);
}

export async function createPresentation(repoRoot, body) {
  const title =
    typeof body?.title === 'string' && body.title.trim()
      ? body.title.trim()
      : 'Naamloze presentatie';
  const initialLang = body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : 'nl';
  const pres = newPresentation({
    title,
    theme: body?.theme || 'default',
  });

  // New presentation UX: make the first title slide read naturally.
  // Keep the presentation title itself as the concise name, but use a friendlier
  // slide title like "Presentatie over <name>" / "Presentation about <name>".
  try {
    const s0 = Array.isArray(pres.slides) ? pres.slides[0] : null;
    if (s0?.type === 'title-slide') {
      s0.content = s0.content && typeof s0.content === 'object' ? s0.content : {};
      const prefix = initialLang === 'en-GB' ? 'Presentation about ' : 'Presentatie over ';
      const wanted = `${prefix}${title}`;
      // Respect schema max length (120) with a conservative trim.
      s0.content.title =
        wanted.length > 120 ? wanted.slice(0, 117).trimEnd() + '…' : wanted;
    }
  } catch {
    // ignore
  }

  if (typeof body?.ownerEmail === 'string' && body.ownerEmail.trim())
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

export async function updatePresentation(repoRoot, id, body) {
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
    const err = new Error(`Validation failed: ${v.errors.join('; ')}`);
    err.statusCode = 400;
    throw err;
  }

  await writePresentation(repoRoot, candidate);
  return candidate;
}

export async function deletePresentation(repoRoot, id) {
  return await deletePresentationFile(repoRoot, id);
}




