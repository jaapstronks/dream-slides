import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

function libraryPath(repoRoot) {
  return path.join(repoRoot, 'server', 'data', 'image-library.json');
}

async function readJsonIfExists(p) {
  try {
    const raw = await fs.readFile(p, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readLibrary(repoRoot) {
  const p = libraryPath(repoRoot);
  const parsed = await readJsonIfExists(p);
  if (Array.isArray(parsed)) return { items: parsed };
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items))
    return { items: parsed.items };
  return { items: [] };
}

async function writeLibrary(repoRoot, lib) {
  const p = libraryPath(repoRoot);
  await fs.mkdir(path.dirname(p), { recursive: true });
  const tmp = path.join(
    path.dirname(p),
    `image-library.${crypto.randomUUID()}.tmp`
  );
  await fs.writeFile(tmp, JSON.stringify(lib, null, 2), 'utf8');
  await fs.rename(tmp, p);
}

function cleanStr(v, { max = 5000 } = {}) {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) return '';
  return t.slice(0, max);
}

export async function listImageLibrary(repoRoot) {
  const lib = await readLibrary(repoRoot);
  const items = Array.isArray(lib.items) ? lib.items : [];
  // Sort by title (stable), then newest first.
  return items
    .slice()
    .sort((a, b) => {
      const at = String(a?.title || '').toLowerCase();
      const bt = String(b?.title || '').toLowerCase();
      if (at !== bt) return at.localeCompare(bt);
      return String(b?.created || '').localeCompare(String(a?.created || ''));
    });
}

export async function getImageLibraryItem(repoRoot, id) {
  const lib = await readLibrary(repoRoot);
  const items = Array.isArray(lib.items) ? lib.items : [];
  return (
    items.find((x) => x && typeof x === 'object' && x.id === id) ||
    null
  );
}

export async function createImageLibraryItem(repoRoot, input) {
  const url = cleanStr(input?.url, { max: 500 });
  if (!url) {
    const err = new Error('url is required');
    err.statusCode = 400;
    throw err;
  }

  const now = new Date().toISOString();
  const item = {
    id: crypto.randomUUID(),
    url,
    title: cleanStr(input?.title, { max: 160 }),
    photographer: cleanStr(input?.photographer, { max: 120 }),
    altNl: cleanStr(input?.altNl, { max: 220 }),
    altEn: cleanStr(input?.altEn, { max: 220 }),
    created: now,
    modified: now,
  };

  const lib = await readLibrary(repoRoot);
  lib.items = Array.isArray(lib.items) ? lib.items : [];
  lib.items.push(item);
  await writeLibrary(repoRoot, lib);
  return item;
}

export async function updateImageLibraryItem(repoRoot, id, patch) {
  const lib = await readLibrary(repoRoot);
  lib.items = Array.isArray(lib.items) ? lib.items : [];
  const idx = lib.items.findIndex((x) => x?.id === id);
  if (idx < 0) return null;

  const cur = lib.items[idx] || {};
  const next = {
    ...cur,
    url: cleanStr(patch?.url, { max: 500 }) || cur.url,
    title: cleanStr(patch?.title, { max: 160 }),
    photographer: cleanStr(patch?.photographer, { max: 120 }),
    altNl: cleanStr(patch?.altNl, { max: 220 }),
    altEn: cleanStr(patch?.altEn, { max: 220 }),
    modified: new Date().toISOString(),
  };

  // Preserve created/id
  next.id = cur.id;
  next.created = cur.created;

  lib.items[idx] = next;
  await writeLibrary(repoRoot, lib);
  return next;
}

export async function deleteImageLibraryItem(repoRoot, id) {
  const lib = await readLibrary(repoRoot);
  lib.items = Array.isArray(lib.items) ? lib.items : [];
  const before = lib.items.length;
  lib.items = lib.items.filter((x) => x?.id !== id);
  if (lib.items.length === before) return false;
  await writeLibrary(repoRoot, lib);
  return true;
}










