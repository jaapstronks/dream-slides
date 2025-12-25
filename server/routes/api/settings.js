import {
  badRequest,
  json,
  methodNotAllowed,
  serveJson,
  unauthorized,
} from '../../utils/http.js';
import {
  readAppSettings,
  readUserSettings,
  writeAppSettings,
  writeUserSettings,
} from '../../storage/settings.js';

export async function handleSettings({ repoRoot, req, res, url, authedUser }) {
  // Global (app-wide) settings:
  // - readable by any authenticated user (so the editor can respect supported languages)
  // - writable by admins only
  if (url.pathname === '/api/settings/app') {
    if (req.method === 'GET') {
      const settings = await readAppSettings(repoRoot);
      // Webhook URLs are admin-only; keep them out of non-admin clients.
      if (!authedUser?.isAdmin) {
        try {
          delete settings.webhooks;
        } catch {
          // ignore
        }
      }
      serveJson(res, 200, { settings });
      return true;
    }
    if (req.method === 'PUT') {
      if (!authedUser?.isAdmin) return unauthorized(res);
      const body = await json(req);
      if (!body || typeof body !== 'object')
        return badRequest(res, 'Missing JSON body');
      const settings = await writeAppSettings(repoRoot, body);
      serveJson(res, 200, { settings });
      return true;
    }
    return methodNotAllowed(res, ['GET', 'PUT']);
  }

  // Per-user settings:
  // - profile (display name)
  // - UI language / language mode preference
  if (url.pathname === '/api/settings/me') {
    const email = String(authedUser?.email || '').trim();
    if (!email) return unauthorized(res);

    if (req.method === 'GET') {
      const settings = await readUserSettings(repoRoot, email);
      serveJson(res, 200, { settings });
      return true;
    }
    if (req.method === 'PUT') {
      const body = await json(req);
      if (!body || typeof body !== 'object')
        return badRequest(res, 'Missing JSON body');
      const settings = await writeUserSettings(repoRoot, email, body);
      serveJson(res, 200, { settings });
      return true;
    }
    return methodNotAllowed(res, ['GET', 'PUT']);
  }

  return false;
}



