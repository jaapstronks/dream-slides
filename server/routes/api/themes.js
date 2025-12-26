import { serveJson } from '../../utils/http.js';
import { listThemeIds, loadTheme } from '../../utils/themes.js';
import { sandboxEnabled } from '../../config/sandbox.js';

export async function handleThemes({ repoRoot, req, res, url }) {
  if (url.pathname !== '/api/themes' || req.method !== 'GET') return false;

  const ids = await listThemeIds(repoRoot);
  const filteredIds = sandboxEnabled()
    ? ids.filter((id) => String(id).startsWith('sandbox-'))
    : ids;

  const out = [];
  for (const id of filteredIds) {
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









