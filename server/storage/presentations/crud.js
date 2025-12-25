import {
  newPresentation,
  validatePresentation,
} from '../../../shared/slide-schemas.js';
import { normalizeSlides } from './slides.js';
import { normalizeI18n } from './i18n.js';
import { cryptoUuid } from '../../../shared/slide-types/helpers.js';
import {
  deletePresentationFile,
  readPresentation,
  writePresentation,
} from './io.js';
import { normalizePresentationScope } from '../../utils/presentation-authz.js';
import {
  createPresentationVersion,
  listPresentationVersions,
  prunePresentationVersions,
} from './versions.js';

function normalizeEmail(e) {
  const s = String(e || '').trim().toLowerCase();
  return s || null;
}

function normalizeMeta(pres) {
  if (!pres || typeof pres !== 'object') return pres;
  pres.scope = normalizePresentationScope(pres.scope);
  const rev = Number(pres.revision);
  pres.revision = Number.isFinite(rev) && rev > 0 ? Math.floor(rev) : 1;

  // Keep ownerEmail as-is (legacy auth field).
  const owner = normalizeEmail(pres.ownerEmail);
  pres.ownerEmail = owner || null;

  const createdBy = normalizeEmail(pres.createdBy) || owner;
  pres.createdBy = createdBy || null;
  const updatedBy = normalizeEmail(pres.updatedBy) || createdBy || owner;
  pres.updatedBy = updatedBy || null;

  return pres;
}

function conflictError(existing) {
  const err = new Error('Conflict: presentation was updated by someone else. Reload and try again.');
  err.statusCode = 409;
  err.details = {
    id: existing?.id,
    revision: existing?.revision,
    modified: existing?.modified,
    updatedBy: existing?.updatedBy || null,
  };
  return err;
}

async function maybeAutoSnapshot(repoRoot, pres, { actorEmail = null, reason = 'autosave' } = {}) {
  // Keep snapshots light and bounded. Throttle so we don't snapshot on every autosave tick.
  // Heuristic: at most 1 snapshot per 2 minutes per presentation.
  try {
    const pid = String(pres?.id || '').trim();
    if (!pid) return;
    const existing = await listPresentationVersions(repoRoot, pid);
    const last = existing?.[0] || null;
    const lastCreated = last?.created ? new Date(last.created).getTime() : 0;
    if (lastCreated && Date.now() - lastCreated < 2 * 60 * 1000) return;
    await createPresentationVersion(repoRoot, pid, pres, {
      actorEmail,
      reason,
    });
    await prunePresentationVersions(repoRoot, pid, { keep: 50 });
  } catch {
    // snapshots are best-effort; never fail saves because versioning failed
  }
}

export async function getPresentation(repoRoot, id) {
  const pres = await readPresentation(repoRoot, id);
  return normalizeMeta(pres);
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
    lang: initialLang,
  });
  pres.lang = initialLang;

  // Allow a small set of safe deck-level settings at creation time.
  // (Keep this allowlisted; do not accept arbitrary settings blobs from clients.)
  try {
    if (typeof body?.settings?.stepParagraphs === 'boolean') {
      pres.settings = pres.settings && typeof pres.settings === 'object' ? pres.settings : {};
      pres.settings.stepParagraphs = body.settings.stepParagraphs;
    }
    const presetRaw =
      typeof body?.settings?.transitions?.preset === 'string'
        ? body.settings.transitions.preset
        : '';
    const preset = String(presetRaw || '').trim();
    const allowed = new Set(['none', 'fade', 'slide', 'push', 'cube']);
    if (allowed.has(preset)) {
      pres.settings = pres.settings && typeof pres.settings === 'object' ? pres.settings : {};
      pres.settings.transitions =
        pres.settings.transitions && typeof pres.settings.transitions === 'object'
          ? pres.settings.transitions
          : {};
      pres.settings.transitions.preset = preset;
    }
  } catch {
    // ignore
  }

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
  pres.scope = 'private';
  pres.createdBy = pres.ownerEmail || null;
  pres.updatedBy = pres.ownerEmail || null;
  pres.revision = 1;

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
  return normalizeMeta(pres);
}

export async function updatePresentation(repoRoot, id, body, opts = {}) {
  const existing = await getPresentation(repoRoot, id);
  if (!existing) return null;
  normalizeMeta(existing);

  const expectedRevisionRaw = opts?.expectedRevision;
  const expectedRevision =
    expectedRevisionRaw == null ? null : Number(expectedRevisionRaw);
  if (
    expectedRevision != null &&
    Number.isFinite(expectedRevision) &&
    Number(existing.revision) !== expectedRevision
  ) {
    throw conflictError(existing);
  }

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

  // Collaboration metadata (Phase 1)
  const allowScopeChange = !!opts?.allowScopeChange;
  candidate.scope = allowScopeChange
    ? normalizePresentationScope(candidate.scope)
    : normalizePresentationScope(existing.scope);
  candidate.createdBy = existing.createdBy || existing.ownerEmail || null;
  candidate.updatedBy = normalizeEmail(opts?.actorEmail) || existing.updatedBy || existing.ownerEmail || null;
  const prevRev = Number(existing.revision) || 1;
  candidate.revision = prevRev + 1;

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
  await maybeAutoSnapshot(repoRoot, candidate, {
    actorEmail: normalizeEmail(opts?.actorEmail),
    reason: opts?.reason || (opts?.restoreFromVersionId ? 'restore' : 'autosave'),
  });
  return normalizeMeta(candidate);
}

export async function deletePresentation(repoRoot, id) {
  return await deletePresentationFile(repoRoot, id);
}

function prefixedTitleForLang(title, lang) {
  const base = String(title || '').trim() || 'Untitled';
  const l = lang === 'nl' ? 'nl' : lang === 'en-GB' ? 'en-GB' : null;
  if (l === 'nl') return `Kopie van ${base}`;
  return `Copy of ${base}`;
}

function applyIdMapToSlides(slides, { slideIdMap, pollIdMap } = {}) {
  const out = Array.isArray(slides) ? slides : [];
  for (const s of out) {
    if (!s || typeof s !== 'object') continue;
    const sid = typeof s.id === 'string' ? s.id : '';
    if (sid && slideIdMap?.has?.(sid)) s.id = slideIdMap.get(sid);
    if (s.type === 'poll-slide') {
      const pid =
        s?.content && typeof s.content === 'object' && typeof s.content.pollId === 'string'
          ? s.content.pollId
          : '';
      if (pid && pollIdMap?.has?.(pid)) {
        s.content = s.content && typeof s.content === 'object' ? s.content : {};
        s.content.pollId = pollIdMap.get(pid);
      }
    }
  }
  return out;
}

export async function duplicatePresentation(repoRoot, id, opts = {}) {
  const existing = await getPresentation(repoRoot, id);
  if (!existing) return null;

  const actorEmail = normalizeEmail(opts?.actorEmail);
  const dominant =
    existing?.i18n?.dominant === 'nl' || existing?.i18n?.dominant === 'en-GB'
      ? existing.i18n.dominant
      : existing?.lang === 'en-GB'
        ? 'en-GB'
        : 'nl';

  const now = new Date().toISOString();
  const copy = structuredClone(existing);

  // New identity + ownership.
  copy.id = cryptoUuid();
  copy.created = now;
  copy.modified = now;
  copy.revision = 1;
  copy.ownerEmail = actorEmail || null;
  copy.createdBy = actorEmail || null;
  copy.updatedBy = actorEmail || null;
  copy.scope = 'private';

  // A duplicated deck should not be published by default.
  try {
    delete copy.published;
  } catch {
    // ignore
  }

  // Map slide ids consistently across i18n versions so language switching keeps selection stable.
  const slideIdMap = new Map();
  const pollIdMap = new Map();

  const seedSlideArrays = [];
  if (Array.isArray(existing?.slides)) seedSlideArrays.push(existing.slides);
  const vers = existing?.i18n?.versions;
  if (vers && typeof vers === 'object') {
    for (const v of Object.values(vers)) {
      if (v && typeof v === 'object' && Array.isArray(v.slides))
        seedSlideArrays.push(v.slides);
    }
  }

  for (const arr of seedSlideArrays) {
    for (const s of arr || []) {
      const sid = typeof s?.id === 'string' ? s.id : '';
      if (sid && !slideIdMap.has(sid)) slideIdMap.set(sid, cryptoUuid());
      if (s?.type === 'poll-slide') {
        const pid =
          s?.content && typeof s.content === 'object' && typeof s.content.pollId === 'string'
            ? s.content.pollId
            : '';
        if (pid && !pollIdMap.has(pid)) pollIdMap.set(pid, cryptoUuid());
      }
    }
  }

  // Update main slides
  copy.slides = applyIdMapToSlides(copy.slides, { slideIdMap, pollIdMap });

  // Update i18n versions (if any)
  if (copy?.i18n && typeof copy.i18n === 'object') {
    copy.i18n.versions =
      copy.i18n.versions && typeof copy.i18n.versions === 'object'
        ? copy.i18n.versions
        : {};
    for (const [lang, vRaw] of Object.entries(copy.i18n.versions || {})) {
      const v = vRaw && typeof vRaw === 'object' ? vRaw : {};
      if (typeof v.title === 'string') v.title = prefixedTitleForLang(v.title, lang);
      if (Array.isArray(v.slides))
        v.slides = applyIdMapToSlides(v.slides, { slideIdMap, pollIdMap });
      copy.i18n.versions[lang] = v;
    }
    // Keep main title in sync with dominant version when possible.
    const dTitle = copy.i18n.versions?.[dominant]?.title;
    if (typeof dTitle === 'string' && dTitle.trim()) copy.title = dTitle.trim();
    else copy.title = prefixedTitleForLang(copy.title, dominant);
    copy.lang = dominant;
    copy.i18n.active = dominant;
    copy.i18n.dominant = dominant;
  } else {
    copy.title = prefixedTitleForLang(copy.title, dominant);
    copy.lang = dominant;
  }

  copy.slides = normalizeSlides(copy.slides);
  normalizeI18n(copy);

  const v = validatePresentation(copy);
  if (!v.ok) {
    const err = new Error(`Validation failed: ${v.errors.join('; ')}`);
    err.statusCode = 400;
    throw err;
  }

  await writePresentation(repoRoot, copy);
  return normalizeMeta(copy);
}




