import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  newPresentation,
  validatePresentation,
} from '../../shared/slide-schemas.js';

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
    const first = pres.slides?.[0];
    out.push({
      id: pres.id,
      title: pres.title,
      modified: pres.modified,
      created: pres.created,
      theme: pres.theme,
      ownerEmail: pres.ownerEmail || null,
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

  // If slides are missing ids, fill them.
  if (Array.isArray(candidate.slides)) {
    candidate.slides = candidate.slides.map((s) => ({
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
