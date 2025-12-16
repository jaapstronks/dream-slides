import {
  createPresentation,
  deletePresentation,
  getPresentation,
  listPresentations,
  updatePresentation,
} from '../../storage/presentations.js';
import {
  badRequest,
  json,
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../utils/http.js';
import { deckToPresentationParts } from '../../../shared/slide-types.js';

export async function handlePresentations({
  repoRoot,
  req,
  res,
  url,
  authedUser,
}) {
  // Presentations
  if (url.pathname === '/api/presentations' && req.method === 'GET') {
    const list = await listPresentations(repoRoot);
    if (!authedUser?.isAdmin)
      return serveJson(
        res,
        200,
        list.filter(
          (p) => p.ownerEmail && p.ownerEmail === authedUser?.email
        )
      );
    serveJson(res, 200, list);
    return true;
  }

  if (url.pathname === '/api/presentations' && req.method === 'POST') {
    const body = await json(req);
    const created = await createPresentation(repoRoot, {
      ...body,
      ownerEmail: authedUser?.email || null,
    });
    serveJson(res, 201, created);
    return true;
  }

  // Import (portable JSON deck format)
  if (url.pathname === '/api/presentations/import/json' && req.method === 'POST') {
    const body = await json(req);
    const deck = body?.deck || body;
    const parts = deckToPresentationParts(deck);
    const created = await createPresentation(repoRoot, {
      title: parts.title,
      theme: parts.theme,
      ownerEmail: authedUser?.email || null,
    });
    const updated = await updatePresentation(repoRoot, created.id, {
      ...created,
      title: parts.title,
      theme: parts.theme,
      slides: parts.slides,
    });
    serveJson(res, 201, updated);
    return true;
  }

  const presMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)$/);
  if (presMatch) {
    const id = presMatch[1];
    if (req.method === 'GET') {
      const pres = await getPresentation(repoRoot, id);
      if (!pres) return notFound(res);
      if (!authedUser?.isAdmin && pres?.ownerEmail !== authedUser?.email)
        return unauthorized(res);
      serveJson(res, 200, pres);
      return true;
    }
    if (req.method === 'PUT') {
      const body = await json(req);
      const existing = await getPresentation(repoRoot, id);
      if (!existing) return notFound(res);
      if (!authedUser?.isAdmin && existing?.ownerEmail !== authedUser?.email)
        return unauthorized(res);
      const updated = await updatePresentation(repoRoot, id, body);
      if (!updated) return notFound(res);
      serveJson(res, 200, updated);
      return true;
    }
    if (req.method === 'DELETE') {
      const existing = await getPresentation(repoRoot, id);
      if (!existing) return notFound(res);
      if (!authedUser?.isAdmin && existing?.ownerEmail !== authedUser?.email)
        return unauthorized(res);
      const deleted = await deletePresentation(repoRoot, id);
      if (!deleted) return notFound(res);
      serveJson(res, 200, { ok: true });
      return true;
    }
    return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
  }

  // This module purposely does NOT handle export/publish routes.
  // Those live in `export.js` and `publish.js`.

  // Note: keep a tiny placeholder route for early "bad import" debugging.
  if (url.pathname === '/api/presentations/import' && req.method === 'POST') {
    return badRequest(res, 'Use /api/presentations/import/json');
  }

  return false;
}




