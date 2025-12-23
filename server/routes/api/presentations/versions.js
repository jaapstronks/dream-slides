import { getPresentation } from '../../../storage/presentations.js';
import {
  createPresentationVersion,
  listPresentationVersions,
} from '../../../storage/presentations/versions.js';
import {
  json,
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../../utils/http.js';
import {
  canReadPresentation,
  canWritePresentation,
} from '../../../utils/presentation-authz.js';

export async function handlePresentationVersions(
  { repoRoot, req, res, authedUser } = {},
  id
) {
  const pres = await getPresentation(repoRoot, id);
  if (!pres) return notFound(res);
  if (!canReadPresentation({ user: authedUser, pres })) return unauthorized(res);

  if (req.method === 'GET') {
    const versions = await listPresentationVersions(repoRoot, id);
    serveJson(res, 200, versions);
    return true;
  }

  if (req.method === 'POST') {
    if (!canWritePresentation({ user: authedUser, pres })) return unauthorized(res);
    const body = await json(req);
    const label = typeof body?.label === 'string' ? body.label.trim() : '';
    const snap = await createPresentationVersion(repoRoot, id, pres, {
      actorEmail: authedUser?.email || null,
      reason: 'manual',
      label,
    });
    serveJson(res, 201, {
      ok: true,
      version: snap
        ? {
            id: snap.id,
            created: snap.created,
            createdBy: snap.createdBy || null,
            reason: snap.reason || 'manual',
            revision: snap.revision || null,
            title: snap.title || '',
          }
        : null,
    });
    return true;
  }

  return methodNotAllowed(res, ['GET', 'POST']);
}


