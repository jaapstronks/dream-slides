import {
  deletePresentation,
  getPresentation,
  updatePresentation,
} from '../../../storage/presentations.js';
import {
  json,
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../../utils/http.js';
import {
  canDeletePresentation,
  canReadPresentation,
  canWritePresentation,
} from '../../../utils/presentation-authz.js';
import { parseIfMatchRevision } from './helpers.js';

export async function handlePresentationItem(
  { repoRoot, req, res, url, authedUser } = {},
  id
) {
  if (req.method === 'GET') {
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres })) return unauthorized(res);
    const lang = url.searchParams.get('lang');
    if (
      (lang === 'nl' || lang === 'en-GB') &&
      pres?.i18n?.versions &&
      typeof pres.i18n.versions === 'object' &&
      pres.i18n.versions?.[lang]
    ) {
      const v = pres.i18n.versions[lang];
      const projected = {
        ...pres,
        title: typeof v?.title === 'string' ? v.title : pres.title,
        slides: Array.isArray(v?.slides) ? v.slides : pres.slides,
        i18n: {
          ...(pres.i18n && typeof pres.i18n === 'object' ? pres.i18n : {}),
          active: lang,
        },
      };
      serveJson(res, 200, projected);
      return true;
    }
    serveJson(res, 200, pres);
    return true;
  }

  if (req.method === 'PUT') {
    const body = await json(req);
    const existing = await getPresentation(repoRoot, id);
    if (!existing) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres: existing }))
      return unauthorized(res);

    const expectedRevision = authedUser?.isAdmin ? null : parseIfMatchRevision(req);
    if (!authedUser?.isAdmin && expectedRevision == null)
      return serveJson(res, 428, { error: 'Missing If-Match revision' });

    let updated = null;
    try {
      updated = await updatePresentation(repoRoot, id, body, {
        expectedRevision,
        actorEmail: authedUser?.email || null,
      });
    } catch (e) {
      if (e?.statusCode)
        return serveJson(res, e.statusCode, {
          error: e.message,
          details: e.details || null,
        });
      throw e;
    }
    if (!updated) return notFound(res);
    serveJson(res, 200, updated);
    return true;
  }

  if (req.method === 'DELETE') {
    const existing = await getPresentation(repoRoot, id);
    if (!existing) return notFound(res);
    if (!canDeletePresentation({ user: authedUser, pres: existing }))
      return unauthorized(res);
    const deleted = await deletePresentation(repoRoot, id);
    if (!deleted) return notFound(res);
    serveJson(res, 200, { ok: true });
    return true;
  }

  return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
}


