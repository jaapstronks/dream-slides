import {
  badRequest,
  json,
  methodNotAllowed,
  serveJson,
  unauthorized,
  notFound,
} from '../../utils/http.js';
import {
  createPersonalLibraryItem,
  createTeamLibraryItem,
  deletePersonalLibraryItem,
  deleteTeamLibraryItem,
  listPersonalLibrary,
  listTeamLibrary,
  updatePersonalLibraryItem,
  updateTeamLibraryItem,
  setTeamLibraryItemTrashed,
} from '../../storage/slide-library.js';

function cleanThemeId(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.slice(0, 80);
}

export async function handleSlideLibrary({ repoRoot, req, res, url, authedUser }) {
  if (!url.pathname.startsWith('/api/slide-library')) return false;
  if (!authedUser) return unauthorized(res);

  const themeId = cleanThemeId(url.searchParams.get('theme') || '');
  const email = String(authedUser?.email || '').trim().toLowerCase();

  // Personal library
  if (url.pathname === '/api/slide-library/personal') {
    if (req.method === 'GET') {
      const out = await listPersonalLibrary(repoRoot, email, { themeId });
      serveJson(res, 200, out);
      return true;
    }
    if (req.method === 'POST') {
      const body = await json(req);
      const r = await createPersonalLibraryItem(repoRoot, email, body, {
        actorEmail: email,
      });
      if (!r.ok) return badRequest(res, r.reason);
      serveJson(res, 201, r.item);
      return true;
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const personalIdMatch = url.pathname.match(/^\/api\/slide-library\/personal\/([^/]+)$/);
  if (personalIdMatch) {
    const id = personalIdMatch[1];
    if (req.method === 'PATCH') {
      const body = await json(req);
      const r = await updatePersonalLibraryItem(repoRoot, email, id, body, {
        actorEmail: email,
      });
      if (!r.ok) return r.reason === 'not_found' ? notFound(res) : badRequest(res, r.reason);
      serveJson(res, 200, r.item);
      return true;
    }
    if (req.method === 'DELETE') {
      const r = await deletePersonalLibraryItem(repoRoot, email, id);
      if (!r.ok) return notFound(res);
      serveJson(res, 200, { ok: true });
      return true;
    }
    return methodNotAllowed(res, ['PATCH', 'DELETE']);
  }

  // Team library (workspace-wide)
  if (url.pathname === '/api/slide-library/team') {
    if (req.method === 'GET') {
      const out = await listTeamLibrary(repoRoot, { themeId, userEmail: email });
      serveJson(res, 200, out);
      return true;
    }
    if (req.method === 'POST') {
      const body = await json(req);
      const r = await createTeamLibraryItem(repoRoot, body, { actorEmail: email });
      if (!r.ok) return badRequest(res, r.reason);
      serveJson(res, 201, r.item);
      return true;
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const teamIdMatch = url.pathname.match(/^\/api\/slide-library\/team\/([^/]+)$/);
  if (teamIdMatch) {
    const id = teamIdMatch[1];
    if (req.method === 'PATCH') {
      const body = await json(req);
      // Permission model:
      // - Favorites are per-user and always allowed for authed users.
      // - Trashing (soft delete) is restricted to admins or the creator.
      if (body && typeof body === 'object' && 'trashed' in body) {
        const r = await setTeamLibraryItemTrashed(repoRoot, id, {
          trashed: !!body.trashed,
          actorEmail: email,
          allowTrash: (item, { actorEmail }) => {
            if (authedUser?.isAdmin) return true;
            return String(item?.createdBy || '').toLowerCase() === String(actorEmail || '').toLowerCase();
          },
        });
        if (!r.ok) {
          if (r.reason === 'not_found') return notFound(res);
          if (r.reason === 'forbidden') return unauthorized(res, 'Not allowed');
          return badRequest(res, r.reason);
        }
        serveJson(res, 200, r.item);
        return true;
      }

      const r = await updateTeamLibraryItem(repoRoot, id, body, { actorEmail: email });
      if (!r.ok) return r.reason === 'not_found' ? notFound(res) : badRequest(res, r.reason);
      serveJson(res, 200, r.item);
      return true;
    }
    if (req.method === 'DELETE') {
      const r = await deleteTeamLibraryItem(repoRoot, id, {
        actorEmail: email,
        allowDelete: (item, { actorEmail }) => {
          // Conservative policy:
          // - admins can delete
          // - otherwise only the creator can delete
          if (authedUser?.isAdmin) return true;
          return String(item?.createdBy || '').toLowerCase() === String(actorEmail || '').toLowerCase();
        },
      });
      if (!r.ok) {
        if (r.reason === 'not_found') return notFound(res);
        if (r.reason === 'forbidden') return unauthorized(res, 'Not allowed');
        return badRequest(res, r.reason);
      }
      serveJson(res, 200, { ok: true });
      return true;
    }
    return methodNotAllowed(res, ['PATCH', 'DELETE']);
  }

  return false;
}


