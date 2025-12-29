import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { presDir, presPath } from './paths.js';

export async function readJsonIfExists(p) {
  try {
    const raw = await fs.readFile(p, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function readPresentation(repoRoot, id) {
  return await readJsonIfExists(presPath(repoRoot, id));
}

export async function writePresentation(repoRoot, pres) {
  const dir = presDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${pres.id}.${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(pres, null, 2), 'utf8');
  await fs.rename(tmp, presPath(repoRoot, pres.id));
}

export async function deletePresentationFile(repoRoot, id) {
  try {
    await fs.unlink(presPath(repoRoot, id));
    return true;
  } catch {
    return false;
  }
}













