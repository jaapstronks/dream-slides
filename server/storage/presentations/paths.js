import path from 'node:path';

export function presDir(repoRoot) {
  return path.join(repoRoot, 'server', 'data', 'presentations');
}

export function presPath(repoRoot, id) {
  return path.join(presDir(repoRoot), `${id}.json`);
}







