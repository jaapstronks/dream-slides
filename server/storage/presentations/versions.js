import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir } from '../../config/storage-paths.js';

function versionsDir(repoRoot, presentationId) {
  return path.join(
    dataDir(repoRoot),
    'presentation-versions',
    String(presentationId || '')
  );
}

function safeId(s) {
  return String(s || '').trim();
}

function nowIso() {
  return new Date().toISOString();
}

async function writeJsonAtomic(dir, filename, obj) {
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${filename}.${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(obj, null, 2), 'utf8');
  await fs.rename(tmp, path.join(dir, filename));
}

export async function listPresentationVersions(repoRoot, presentationId) {
  const id = safeId(presentationId);
  if (!id) return [];
  const dir = versionsDir(repoRoot, id);
  try {
    const files = await fs.readdir(dir);
    const out = [];
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const full = path.join(dir, f);
      let raw = '';
      try {
        raw = await fs.readFile(full, 'utf8');
      } catch {
        continue;
      }
      let obj = null;
      try {
        obj = JSON.parse(raw);
      } catch {
        continue;
      }
      if (!obj || typeof obj !== 'object') continue;
      if (String(obj.presentationId || '') !== id) continue;
      out.push({
        id: obj.id,
        created: obj.created,
        createdBy: obj.createdBy || null,
        reason: obj.reason || 'snapshot',
        label: obj.label || '',
        revision: obj.revision || null,
        title: obj.title || '',
      });
    }
    out.sort((a, b) => String(b.created).localeCompare(String(a.created)));
    return out;
  } catch {
    return [];
  }
}

export async function getPresentationVersion(repoRoot, presentationId, versionId) {
  const pid = safeId(presentationId);
  const vid = safeId(versionId);
  if (!pid || !vid) return null;
  const dir = versionsDir(repoRoot, pid);
  const full = path.join(dir, `${vid}.json`);
  try {
    const raw = await fs.readFile(full, 'utf8');
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return null;
    if (String(obj.presentationId || '') !== pid) return null;
    if (String(obj.id || '') !== vid) return null;
    return obj;
  } catch {
    return null;
  }
}

export async function createPresentationVersion(
  repoRoot,
  presentationId,
  pres,
  { actorEmail = null, reason = 'snapshot', label = '' } = {}
) {
  const pid = safeId(presentationId);
  if (!pid) return null;
  const id = crypto.randomUUID();
  const created = nowIso();
  const snap = {
    id,
    presentationId: pid,
    created,
    createdBy: actorEmail || null,
    reason: String(reason || 'snapshot'),
    label: String(label || ''),
    revision: pres?.revision ?? null,
    title: typeof pres?.title === 'string' ? pres.title : '',
    presentation: pres && typeof pres === 'object' ? pres : null,
  };
  const dir = versionsDir(repoRoot, pid);
  await writeJsonAtomic(dir, `${id}.json`, snap);
  return snap;
}

export async function prunePresentationVersions(
  repoRoot,
  presentationId,
  { keep = 50 } = {}
) {
  const pid = safeId(presentationId);
  if (!pid) return;
  const dir = versionsDir(repoRoot, pid);
  let files = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    return;
  }
  const jsonFiles = files.filter((f) => f.endsWith('.json'));
  if (jsonFiles.length <= keep) return;

  const metas = [];
  for (const f of jsonFiles) {
    const full = path.join(dir, f);
    try {
      const st = await fs.stat(full);
      metas.push({ f, t: st.mtimeMs });
    } catch {
      // ignore
    }
  }
  metas.sort((a, b) => b.t - a.t);
  const toDelete = metas.slice(keep);
  for (const x of toDelete) {
    try {
      await fs.unlink(path.join(dir, x.f));
    } catch {
      // ignore
    }
  }
}


