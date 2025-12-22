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
import { translatePresentationStrings } from '../../utils/ai.js';
import { translateFieldMap } from '../../utils/ai.js';
import { getFeatureFlags } from '../../config/feature-flags.js';
import {
  buildBlankTargetFromSource,
  computeMissingTranslation,
  normalizeLang,
  otherLang,
  pickVersion,
} from '../../utils/translation-status.js';
import { translatePresentationStringsFillMissing } from '../../utils/ai.js';
import {
  canChangePresentationScope,
  canDeletePresentation,
  canReadPresentation,
  canWritePresentation,
} from '../../utils/presentation-authz.js';
import {
  createPresentationVersion,
  getPresentationVersion,
  listPresentationVersions,
} from '../../storage/presentations/versions.js';
import {
  acquirePresentationLock,
  getPresentationLock,
  refreshPresentationLock,
  releasePresentationLock,
} from '../../utils/presentation-locks.js';

// In-process translation job lock (prevents double-spending tokens)
const missingTranslationJobs = new Map();

function parseIfMatchRevision(req) {
  const raw = String(req?.headers?.['if-match'] || '').trim();
  if (!raw) return null;
  // Accept: 12, "12", W/"12"
  const m = raw.match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export async function handlePresentations({
  repoRoot,
  req,
  res,
  url,
  authedUser,
}) {
  const flags = getFeatureFlags();

  // Presentations
  if (url.pathname === '/api/presentations' && req.method === 'GET') {
    const list = await listPresentations(repoRoot);
    if (!authedUser?.isAdmin) {
      const email = String(authedUser?.email || '').toLowerCase();
      return serveJson(
        res,
        200,
        list.filter((p) => p?.scope === 'workspace' || (p.ownerEmail && p.ownerEmail === email))
      );
    }
    serveJson(res, 200, list);
    return true;
  }

  // Translate a set of arbitrary fields (key -> string). Used for slide-level preview/apply in editor.
  const translateFieldsMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/translate\/fields$/
  );
  if (translateFieldsMatch) {
    const id = translateFieldsMatch[1];
    if (req.method !== 'POST')
      return methodNotAllowed(res, ['POST']);
    if (flags.disableAi) return notFound(res);

    const body = await json(req);
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const from =
      normalizeLang(body?.from) ||
      normalizeLang(pres?.i18n?.active) ||
      normalizeLang(pres?.i18n?.dominant) ||
      'nl';
    const to = normalizeLang(body?.to) || otherLang(from);
    const fields =
      body?.fields && typeof body.fields === 'object'
        ? body.fields
        : {};

    const translations = await translateFieldMap(fields, {
      from,
      to,
      vendor,
    });
    serveJson(res, 200, {
      ok: true,
      from,
      to,
      translations,
    });
    return true;
  }

  // Translate only missing (empty) fields into the other language (safe for manual edits).
  const translateMissingMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/translate\/missing$/
  );
  if (translateMissingMatch) {
    const id = translateMissingMatch[1];
    if (req.method !== 'POST')
      return methodNotAllowed(res, ['POST']);
    if (flags.disableAi) return notFound(res);

    const body = await json(req);
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);

    pres.i18n = pres.i18n && typeof pres.i18n === 'object' ? pres.i18n : {};
    pres.i18n.versions =
      pres.i18n.versions && typeof pres.i18n.versions === 'object'
        ? pres.i18n.versions
        : {};

    const from =
      normalizeLang(body?.from) ||
      normalizeLang(pres.i18n.active) ||
      normalizeLang(pres.i18n.dominant) ||
      'nl';
    const to = normalizeLang(body?.to) || otherLang(from);
    const mode = body?.mode === 'background' ? 'background' : 'wait';

    // Ensure from-version exists.
    const dominant =
      normalizeLang(pres.i18n.dominant) || from;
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

    const src = pickVersion(pres, from);
    const tgtExisting = pres.i18n.versions[to]
      ? pickVersion(pres, to)
      : null;
    const tgt = tgtExisting || buildBlankTargetFromSource(src);

    const missingInfo = computeMissingTranslation({
      source: src,
      target: tgt,
    });
    const missingCount =
      Number(missingInfo?.missingCount || 0) || 0;
    if (!missingCount) {
      serveJson(res, 200, { ok: true, from, to, updated: false, missingCount: 0 });
      return true;
    }

    const jobKey = `${id}:${from}->${to}`;
    const run = async () => {
      // Mark "running" (best-effort, persisted)
      pres.i18n.translation = pres.i18n.translation && typeof pres.i18n.translation === 'object'
        ? pres.i18n.translation
        : {};
      pres.i18n.translation[to] = {
        status: 'running',
        from,
        updatedAt: new Date().toISOString(),
        missingCount,
      };
      await updatePresentation(repoRoot, id, pres, {
        actorEmail: authedUser?.email || null,
      });

      const filled = await translatePresentationStringsFillMissing(
        {
          sourcePresentation: src,
          targetPresentation: tgt,
          missing: missingInfo.missing,
        },
        { from, to, vendor }
      );

      const fresh = await getPresentation(repoRoot, id);
      if (!fresh) return null;
      fresh.i18n = fresh.i18n && typeof fresh.i18n === 'object' ? fresh.i18n : {};
      fresh.i18n.versions =
        fresh.i18n.versions && typeof fresh.i18n.versions === 'object'
          ? fresh.i18n.versions
          : {};
      fresh.i18n.versions[to] = {
        title: filled.title,
        slides: filled.slides,
      };
      fresh.i18n.translation = fresh.i18n.translation && typeof fresh.i18n.translation === 'object'
        ? fresh.i18n.translation
        : {};

      const afterMissing = computeMissingTranslation({
        source: pickVersion(fresh, from),
        target: pickVersion(fresh, to),
      });
      fresh.i18n.translation[to] = {
        status: 'done',
        from,
        updatedAt: new Date().toISOString(),
        missingCount: Number(afterMissing?.missingCount || 0) || 0,
      };

      return await updatePresentation(repoRoot, id, fresh, {
        actorEmail: authedUser?.email || null,
      });
    };

    if (mode === 'background') {
      if (!missingTranslationJobs.has(jobKey)) {
        const p = run()
          .catch(() => null)
          .finally(() => {
            missingTranslationJobs.delete(jobKey);
          });
        missingTranslationJobs.set(jobKey, p);
      }
      serveJson(res, 200, { ok: true, from, to, updated: true, started: true, missingCount });
      return true;
    }

    // wait
    const updated = await run();
    serveJson(res, 200, {
      ok: true,
      from,
      to,
      updated: true,
      started: false,
      missingCount,
      presentation: updated,
    });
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
    if (flags.disableAi) return notFound(res);

    const body = await json(req);
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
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
    const fillMissing = body?.fillMissing !== false; // default true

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

    if (pres.i18n.versions[to] && !overwrite && !fillMissing)
      return badRequest(
        res,
        `Target language version already exists (${to}). Pass { overwrite: true } to replace it.`
      );

    const src =
      pres.i18n.versions[from] && typeof pres.i18n.versions[from] === 'object'
        ? pres.i18n.versions[from]
        : { title: pres.title, slides: pres.slides };

    const existingTarget =
      !overwrite && pres.i18n.versions[to] && typeof pres.i18n.versions[to] === 'object'
        ? pres.i18n.versions[to]
        : null;
    const translated = await translatePresentationStrings(
      { title: src.title, slides: src.slides },
      { from, to, existingTarget, fillMissing: !!fillMissing && !overwrite }
    );

    pres.i18n.versions[to] = {
      title: translated.title,
      slides: translated.slides,
    };

    // Persist (server-side update will keep top-level aligned to dominant)
    const updated = await updatePresentation(repoRoot, id, pres, {
      actorEmail: authedUser?.email || null,
    });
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
    }, {
      actorEmail: authedUser?.email || null,
    });
    serveJson(res, 201, updated);
    return true;
  }

  const scopeMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/scope$/
  );
  if (scopeMatch) {
    const id = scopeMatch[1];
    if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH']);
    const existing = await getPresentation(repoRoot, id);
    if (!existing) return notFound(res);
    if (!authedUser) return unauthorized(res);

    const body = await json(req);
    const nextScope = body?.scope === 'workspace' ? 'workspace' : body?.scope === 'private' ? 'private' : null;
    if (!nextScope) return badRequest(res, 'Invalid scope');
    if (!canChangePresentationScope({ user: authedUser, pres: existing, nextScope }))
      return unauthorized(res);

    const expectedRevision = authedUser?.isAdmin ? null : parseIfMatchRevision(req);
    if (!authedUser?.isAdmin && expectedRevision == null)
      return serveJson(res, 428, { error: 'Missing If-Match revision' });

    const nextPres = { ...existing, scope: nextScope };
    try {
      const updated = await updatePresentation(repoRoot, id, nextPres, {
        expectedRevision,
        actorEmail: authedUser?.email || null,
        allowScopeChange: true,
      });
      serveJson(res, 200, updated);
    } catch (e) {
      if (e?.statusCode) return serveJson(res, e.statusCode, { error: e.message, details: e.details || null });
      throw e;
    }
    return true;
  }

  const presMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)$/);
  if (presMatch) {
    const id = presMatch[1];
    if (req.method === 'GET') {
      const pres = await getPresentation(repoRoot, id);
      if (!pres) return notFound(res);
      if (!canReadPresentation({ user: authedUser, pres }))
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
        if (e?.statusCode) return serveJson(res, e.statusCode, { error: e.message, details: e.details || null });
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

  // Version history (snapshots)
  const versionsMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/versions$/
  );
  if (versionsMatch) {
    const id = versionsMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    if (req.method === 'GET') {
      const versions = await listPresentationVersions(repoRoot, id);
      serveJson(res, 200, versions);
      return true;
    }

    if (req.method === 'POST') {
      if (!canWritePresentation({ user: authedUser, pres }))
        return unauthorized(res);
      const body = await json(req);
      const label =
        typeof body?.label === 'string' ? body.label.trim() : '';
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

  const restoreMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/versions\/([^/]+)\/restore$/
  );
  if (restoreMatch) {
    const id = restoreMatch[1];
    const versionId = restoreMatch[2];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);

    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const expectedRevision = authedUser?.isAdmin ? null : parseIfMatchRevision(req);
    if (!authedUser?.isAdmin && expectedRevision == null)
      return serveJson(res, 428, { error: 'Missing If-Match revision' });

    const v = await getPresentationVersion(repoRoot, id, versionId);
    const snapPres = v?.presentation;
    if (!v || !snapPres) return notFound(res);

    // Safety net: snapshot current state before restoring.
    try {
      await createPresentationVersion(repoRoot, id, pres, {
        actorEmail: authedUser?.email || null,
        reason: 'pre_restore',
        label: `before restore ${versionId}`,
      });
    } catch {
      // best-effort
    }

    try {
      const updated = await updatePresentation(repoRoot, id, snapPres, {
        expectedRevision,
        actorEmail: authedUser?.email || null,
        restoreFromVersionId: versionId,
        reason: 'restore',
      });
      serveJson(res, 200, { ok: true, presentation: updated });
    } catch (e) {
      if (e?.statusCode)
        return serveJson(res, e.statusCode, {
          error: e.message,
          details: e.details || null,
        });
      throw e;
    }
    return true;
  }

  // Presence / soft locks (advisory)
  const lockStatusMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock$/
  );
  if (lockStatusMatch) {
    const id = lockStatusMatch[1];
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const lock = getPresentationLock(id);
    serveJson(res, 200, { ok: true, lock });
    return true;
  }

  const lockAcquireMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock\/acquire$/
  );
  if (lockAcquireMatch) {
    const id = lockAcquireMatch[1];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const result = acquirePresentationLock(id, {
      email: authedUser?.email,
      name: authedUser?.name,
    });
    serveJson(res, result.ok ? 200 : 409, result);
    return true;
  }

  const lockRefreshMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock\/refresh$/
  );
  if (lockRefreshMatch) {
    const id = lockRefreshMatch[1];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const result = refreshPresentationLock(id, {
      email: authedUser?.email,
    });
    serveJson(res, result.ok ? 200 : 409, result);
    return true;
  }

  const lockReleaseMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock\/release$/
  );
  if (lockReleaseMatch) {
    const id = lockReleaseMatch[1];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const result = releasePresentationLock(id, {
      email: authedUser?.email,
    });
    serveJson(res, result.ok ? 200 : 409, result);
    return true;
  }

  // This module purposely does NOT handle export/publish routes.
  // Those live in `export.js` and `publish.js`.

  // Note: keep a tiny placeholder route for early "bad import" debugging.
  if (url.pathname === '/api/presentations/import' && req.method === 'POST') {
    return badRequest(res, 'Use /api/presentations/import/json');
  }

  return false;
}




