import fs from 'node:fs/promises';
import path from 'node:path';
import { serveJson } from '../../utils/http.js';
import { loadTheme } from '../../utils/themes.js';

export async function handleThemes({ repoRoot, req, res, url }) {
  if (url.pathname !== '/api/themes' || req.method !== 'GET') return false;

  const dir = path.join(repoRoot, 'themes');
  let files = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    files = [];
  }

  const ids = files
    .filter((f) => String(f).toLowerCase().endsWith('.json'))
    .map((f) => f.replace(/\.json$/i, ''))
    .filter(Boolean);

  const out = [];
  for (const id of ids) {
    try {
      // `loadTheme` normalizes and falls back to ciiic if needed.
      // We still return the requested id so the UI can show what's available.
      const t = await loadTheme(repoRoot, id);
      out.push({
        id: String(t?.id || id),
        label: String(t?.label || t?.id || id),
      });
    } catch {
      out.push({ id: String(id), label: String(id) });
    }
  }

  out.sort((a, b) => String(a.label).localeCompare(String(b.label)));
  serveJson(res, 200, { themes: out });
  return true;
}









