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
import { translatePresentationStrings } from '../../utils/openai.js';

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

  // Translate a presentation into the other supported language and store as an i18n version.
  const translateMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/translate$/
  );
  if (translateMatch) {
    const id = translateMatch[1];
    if (req.method !== 'POST')
      return methodNotAllowed(res, ['POST']);

    const body = await json(req);
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!authedUser?.isAdmin && pres?.ownerEmail !== authedUser?.email)
      return unauthorized(res);

    pres.i18n = pres.i18n && typeof pres.i18n === 'object' ? pres.i18n : {};
    pres.i18n.versions =
      pres.i18n.versions && typeof pres.i18n.versions === 'object'
        ? pres.i18n.versions
        : {};

    const from =
      body?.from === 'en-GB' || body?.from === 'nl'
        ? body.from
        : pres.i18n.active === 'en-GB' || pres.i18n.active === 'nl'
        ? pres.i18n.active
        : pres.i18n.dominant === 'en-GB' || pres.i18n.dominant === 'nl'
        ? pres.i18n.dominant
        : 'nl';
    const to =
      body?.to === 'en-GB' || body?.to === 'nl'
        ? body.to
        : from === 'nl'
        ? 'en-GB'
        : 'nl';
    const overwrite = !!body?.overwrite;

    // Ensure from-version exists (back-compat: store current top-level as the dominant version).
    const dominant =
      pres.i18n.dominant === 'en-GB' || pres.i18n.dominant === 'nl'
        ? pres.i18n.dominant
        : from;
    pres.i18n.dominant = dominant;
    pres.i18n.active = from;
    if (!pres.i18n.versions[dominant]) {
      pres.i18n.versions[dominant] = {
        title: pres.title,
        slides: pres.slides,
      };
    }
    if (!pres.i18n.versions[from]) {
      pres.i18n.versions[from] = {
        title: pres.title,
        slides: pres.slides,
      };
    }

    if (pres.i18n.versions[to] && !overwrite)
      return badRequest(
        res,
        `Target language version already exists (${to}). Pass { overwrite: true } to replace it.`
      );

    const src =
      pres.i18n.versions[from] && typeof pres.i18n.versions[from] === 'object'
        ? pres.i18n.versions[from]
        : { title: pres.title, slides: pres.slides };

    const translated = await translatePresentationStrings(
      {
        title: src.title,
        slides: src.slides,
      },
      { from, to }
    );

    pres.i18n.versions[to] = {
      title: translated.title,
      slides: translated.slides,
    };

    // Persist (server-side update will keep top-level aligned to dominant)
    const updated = await updatePresentation(repoRoot, id, pres);
    serveJson(res, 200, {
      ok: true,
      from,
      to,
      presentation: updated,
    });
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
          title:
            typeof v?.title === 'string' ? v.title : pres.title,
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




