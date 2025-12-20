import {
  attachSessionSseClient,
  createPresentSession,
  getPresentSession,
  sendPresentSessionControlCommand,
  setPresentSessionControlEnabled,
  updatePresentSessionState,
} from '../../storage/present-sessions.js';
import {
  badRequest,
  json,
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../utils/http.js';

export async function handlePresentSessions({ repoRoot, req, res, url }) {
  if (url.pathname === '/api/present-sessions' && req.method === 'POST') {
    const body = await json(req);
    const presentationId =
      typeof body?.presentationId === 'string' ? body.presentationId : '';
    if (!presentationId.trim())
      return badRequest(res, 'Expected { presentationId: string }');
    const created = await createPresentSession(repoRoot, {
      presentationId: presentationId.trim(),
    });
    if (!created)
      return badRequest(res, 'Expected { presentationId: string }');
    serveJson(res, 201, created);
    return true;
  }

  const sessStateMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/state$/
  );
  if (sessStateMatch) {
    const sessionId = sessStateMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    if (req.method === 'GET') {
      serveJson(res, 200, {
        sessionId,
        presentationId: s.presentationId,
        slideId: s.state?.slideId || '',
        slideIndex: Number(s.state?.slideIndex || 0) || 0,
        stepIdx: Math.max(0, Number(s.state?.stepIdx || 0) || 0),
        stepParagraphs: !!s.state?.stepParagraphs,
        updatedAt: Number(s.state?.updatedAt || 0) || 0,
        controlEnabled: !!s.controlEnabled,
      });
      return true;
    }
    if (req.method === 'POST') {
      const body = await json(req);
      const presentationId =
        typeof body?.presentationId === 'string' ? body.presentationId : '';
      if (!presentationId.trim() || presentationId.trim() !== s.presentationId)
        return badRequest(res, 'presentationId mismatch');
      const slideId = typeof body?.slideId === 'string' ? body.slideId : '';
      const slideType =
        typeof body?.slideType === 'string' ? body.slideType : '';
      const slideIndex = Number(body?.slideIndex ?? NaN);
      if (!Number.isFinite(slideIndex))
        return badRequest(res, 'slideIndex must be a number');
      const stepIdxRaw = body?.stepIdx;
      const stepIdx =
        stepIdxRaw == null ? undefined : Number(stepIdxRaw ?? NaN);
      if (stepIdx != null && !Number.isFinite(stepIdx))
        return badRequest(res, 'stepIdx must be a number');
      const stepParagraphs =
        typeof body?.stepParagraphs === 'boolean'
          ? body.stepParagraphs
          : undefined;
      const updatedAt =
        body?.updatedAt != null ? Number(body.updatedAt) : Date.now();
      const next = await updatePresentSessionState(repoRoot, sessionId, {
        slideId,
        slideIndex,
        slideType,
        stepIdx: stepIdx != null ? Math.max(0, stepIdx) : undefined,
        stepParagraphs,
        updatedAt,
      });
      serveJson(res, 200, next);
      return true;
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const sessEventsMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/events$/
  );
  if (sessEventsMatch && req.method === 'GET') {
    const sessionId = sessEventsMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('\n');
    await attachSessionSseClient(repoRoot, sessionId, res);
    return true;
  }

  const sessEnableMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/control\/enable$/
  );
  if (sessEnableMatch && req.method === 'POST') {
    const sessionId = sessEnableMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    const next = setPresentSessionControlEnabled(repoRoot, sessionId, true);
    serveJson(res, 200, next);
    return true;
  }

  const sessDisableMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/control\/disable$/
  );
  if (sessDisableMatch && req.method === 'POST') {
    const sessionId = sessDisableMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    const next = setPresentSessionControlEnabled(repoRoot, sessionId, false);
    serveJson(res, 200, next);
    return true;
  }

  const sessControlMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/control$/
  );
  if (sessControlMatch && req.method === 'POST') {
    const sessionId = sessControlMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    const body = await json(req);
    const result = sendPresentSessionControlCommand(repoRoot, sessionId, body);
    if (!result.ok) {
      if (result.reason === 'disabled')
        return unauthorized(
          res,
          'Remote control is disabled for this session'
        );
      return badRequest(res, `Control failed: ${result.reason}`);
    }
    serveJson(res, 200, { ok: true });
    return true;
  }

  return false;
}




