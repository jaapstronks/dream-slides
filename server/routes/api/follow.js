import {
  badRequest,
  json,
  methodNotAllowed,
  notFound,
  serveJson,
} from '../../utils/http.js';
import crypto from 'node:crypto';
import {
  attachSessionSseClient,
  getFollowStateForPresentation,
} from '../../storage/present-sessions.js';
import { getPresentation } from '../../storage/presentations.js';
import {
  attachQuestionsSseClient,
  cancelQuestion,
  createQuestion,
  ensureQuestionsSession,
  listQuestions,
  upvoteQuestion,
} from '../../storage/questions.js';
import {
  computeMissingTranslation,
  otherLang,
  pickVersion,
} from '../../utils/translation-status.js';

function normalizeLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

function pickPresentationForLang(pres, lang) {
  const l = normalizeLang(lang);
  if (
    l &&
    pres?.i18n?.versions &&
    typeof pres.i18n.versions === 'object' &&
    pres.i18n.versions?.[l]
  ) {
    const v = pres.i18n.versions[l];
    return {
      ...pres,
      title: typeof v?.title === 'string' ? v.title : pres.title,
      slides: Array.isArray(v?.slides) ? v.slides : pres.slides,
    };
  }
  return pres;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req) {
  const xf = String(req.headers?.['x-forwarded-proto'] || '').toLowerCase();
  if (xf === 'https') return true;
  return false;
}

function ensureQaDeviceCookie(req) {
  const NAME = 'sb_qa';
  const cookies = parseCookies(req.headers?.cookie);
  const existing = String(cookies[NAME] || '').trim();
  if (existing) return { id: existing, setCookie: null };
  const id =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : crypto.randomBytes(16).toString('hex');
  // Keep it lightweight (not ironclad): stable per-device id via cookie.
  const maxAge = 60 * 60 * 24 * 90; // 90 days
  const parts = [
    `${NAME}=${encodeURIComponent(id)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isHttpsRequest(req)) parts.push('Secure');
  return { id, setCookie: parts.join('; ') };
}

function followMetaFromPresentation(pres) {
  const dominant =
    typeof pres?.i18n?.dominant === 'string' ? pres.i18n.dominant : null;
  const versions =
    pres?.i18n?.versions && typeof pres.i18n.versions === 'object'
      ? pres.i18n.versions
      : {};
  const availableLangs = [];
  if (versions?.nl) availableLangs.push('nl');
  if (versions?.['en-GB']) availableLangs.push('en-GB');
  return {
    dominantLang: normalizeLang(dominant),
    availableLangs,
  };
}

function sseWrite(res, { event, data } = {}) {
  if (!res?.writable || res.writableEnded) return;
  if (event) res.write(`event: ${event}\n`);
  if (data != null) {
    const payload =
      typeof data === 'string' ? data : JSON.stringify(data);
    res.write(`data: ${payload}\n`);
  }
  res.write('\n');
}

function isQaEnabledForPresentation(pres) {
  // Back-compat: default to enabled unless explicitly disabled.
  const v = pres?.settings?.qaEnabled;
  return v !== false;
}

function computeAudienceCapabilitiesFromState(state, pres) {
  const live = String(state?.status || '') === 'live';
  const slideType = String(state?.slideType || '');
  const interaction =
    live && slideType === 'poll-slide' ? { type: 'poll' } : null;
  const dominantInteraction = !!interaction;
  const qaEnabled = isQaEnabledForPresentation(pres);
  return {
    canViewSlide: live,
    canUseQa: live && !dominantInteraction && qaEnabled,
    canUseCaptions: false,
    canUseZoom: false,
    interaction: interaction || undefined,
  };
}

export async function handleFollowPublic({ repoRoot, req, res, url }) {
  const stateMatch = url.pathname.match(/^\/api\/follow\/([^/]+)\/state$/);
  if (stateMatch && req.method === 'GET') {
    const presentationId = stateMatch[1];
    const state = await getFollowStateForPresentation(repoRoot, presentationId);
    const pres = await getPresentation(repoRoot, presentationId);
    serveJson(res, 200, {
      ...state,
      capabilities: computeAudienceCapabilitiesFromState(state, pres),
    });
    return true;
  }

  const questionsMatch = url.pathname.match(
    /^\/api\/follow\/([^/]+)\/questions$/
  );
  if (questionsMatch) {
    const presentationId = questionsMatch[1];
    if (req.method === 'GET') {
      const state = await getFollowStateForPresentation(repoRoot, presentationId);
      const pres = await getPresentation(repoRoot, presentationId);
      const caps = computeAudienceCapabilitiesFromState(state, pres);
      if (state.status !== 'live' || !state.sessionId) {
        const dev = ensureQaDeviceCookie(req);
        serveJson(
          res,
          200,
          {
            ...state,
            capabilities: caps,
            questions: [],
          },
          dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
        );
        return true;
      }
      // If Q&A is disabled at the presentation level, don't leak questions and avoid
      // creating background sessions.
      if (caps.canUseQa === false) {
        const dev = ensureQaDeviceCookie(req);
        serveJson(
          res,
          200,
          {
            ...state,
            capabilities: caps,
            questions: [],
          },
          dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
        );
        return true;
      }
      await ensureQuestionsSession(repoRoot, state.sessionId, { presentationId });
      const questions = (await listQuestions(repoRoot, state.sessionId)) || [];
      const dev = ensureQaDeviceCookie(req);
      serveJson(
        res,
        200,
        {
          ...state,
          capabilities: caps,
          questions,
        },
        dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
      );
      return true;
    }
    if (req.method === 'POST') {
      const state = await getFollowStateForPresentation(repoRoot, presentationId);
      if (state.status !== 'live' || !state.sessionId)
        return badRequest(res, 'Presentation is not live');
      const pres = await getPresentation(repoRoot, presentationId);
      const caps = computeAudienceCapabilitiesFromState(state, pres);
      if (caps.canUseQa === false)
        return badRequest(res, 'Q&A is disabled for this presentation');
      await ensureQuestionsSession(repoRoot, state.sessionId, { presentationId });
      const body = await json(req);
      const dev = ensureQaDeviceCookie(req);
      const authorId = dev.id;
      const authorName =
        typeof body?.authorName === 'string' ? body.authorName : '';
      const originalLang = normalizeLang(body?.lang) || null;
      const text = typeof body?.text === 'string' ? body.text : '';
      const result = await createQuestion(repoRoot, state.sessionId, {
        authorId,
        authorName,
        originalLang,
        text,
      });
      if (!result.ok) {
        serveJson(
          res,
          400,
          { error: result.reason },
          dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
        );
        return true;
      }
      serveJson(
        res,
        201,
        { ok: true, question: result.question },
        dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
      );
      return true;
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const questionsEventsMatch = url.pathname.match(
    /^\/api\/follow\/([^/]+)\/questions\/events$/
  );
  if (questionsEventsMatch && req.method === 'GET') {
    const presentationId = questionsEventsMatch[1];
    const dev = ensureQaDeviceCookie(req);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...(dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}),
    });
    res.write('\n');

    let detach = null;
    let currentSessionId = '';
    let stopped = false;

    const cleanup = () => {
      stopped = true;
      if (typeof detach === 'function') {
        try {
          detach();
        } catch {}
      }
      detach = null;
      currentSessionId = '';
    };

    const tick = async () => {
      if (stopped) return;
      const state = await getFollowStateForPresentation(repoRoot, presentationId);
      const pres = await getPresentation(repoRoot, presentationId);
      const caps = computeAudienceCapabilitiesFromState(state, pres);
      sseWrite(res, {
        event: 'status',
        data: {
          ...state,
          capabilities: caps,
        },
      });

      // If Q&A is disabled at the presentation level, never attach to the questions session.
      if (caps.canUseQa === false) {
        if (typeof detach === 'function') {
          try {
            detach();
          } catch {}
        }
        detach = null;
        currentSessionId = '';
        return;
      }

      if (state.status === 'live' && state.sessionId) {
        if (state.sessionId !== currentSessionId) {
          if (typeof detach === 'function') {
            try {
              detach();
            } catch {}
          }
          detach = null;
          currentSessionId = state.sessionId;
          await ensureQuestionsSession(repoRoot, currentSessionId, { presentationId });
          detach = await attachQuestionsSseClient(repoRoot, currentSessionId, res);
        }
      } else {
        if (typeof detach === 'function') {
          try {
            detach();
          } catch {}
        }
        detach = null;
        currentSessionId = '';
      }
    };

    tick().catch(() => {});
    const tid = setInterval(() => {
      tick().catch(() => {});
    }, 4000);
    tid.unref?.();

    res.on?.('close', () => {
      try {
        clearInterval(tid);
      } catch {}
      cleanup();
    });
    res.on?.('finish', () => {
      try {
        clearInterval(tid);
      } catch {}
      cleanup();
    });

    return true;
  }

  const upvoteMatch = url.pathname.match(
    /^\/api\/follow\/([^/]+)\/questions\/([^/]+)\/upvote$/
  );
  if (upvoteMatch) {
    const presentationId = upvoteMatch[1];
    const questionId = upvoteMatch[2];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    const state = await getFollowStateForPresentation(repoRoot, presentationId);
    if (state.status !== 'live' || !state.sessionId)
      return badRequest(res, 'Presentation is not live');
    const pres = await getPresentation(repoRoot, presentationId);
    const caps = computeAudienceCapabilitiesFromState(state, pres);
    if (caps.canUseQa === false)
      return badRequest(res, 'Q&A is disabled for this presentation');
    await ensureQuestionsSession(repoRoot, state.sessionId, { presentationId });
    const dev = ensureQaDeviceCookie(req);
    const voterId = dev.id;
    const result = await upvoteQuestion(repoRoot, state.sessionId, {
      questionId,
      voterId,
    });
    if (!result.ok) {
      const status = result.reason === 'already_voted' ? 409 : 400;
      serveJson(
        res,
        status,
        { error: result.reason },
        dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
      );
      return true;
    }
    serveJson(
      res,
      200,
      { ok: true, upvotes: result.upvotes },
      dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
    );
    return true;
  }

  const cancelMatch = url.pathname.match(
    /^\/api\/follow\/([^/]+)\/questions\/([^/]+)\/cancel$/
  );
  if (cancelMatch) {
    const presentationId = cancelMatch[1];
    const questionId = cancelMatch[2];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    const state = await getFollowStateForPresentation(repoRoot, presentationId);
    if (state.status !== 'live' || !state.sessionId)
      return badRequest(res, 'Presentation is not live');
    const pres = await getPresentation(repoRoot, presentationId);
    const caps = computeAudienceCapabilitiesFromState(state, pres);
    if (caps.canUseQa === false)
      return badRequest(res, 'Q&A is disabled for this presentation');
    await ensureQuestionsSession(repoRoot, state.sessionId, { presentationId });
    const dev = ensureQaDeviceCookie(req);
    const authorId = dev.id;
    const result = await cancelQuestion(repoRoot, state.sessionId, {
      questionId,
      authorId,
    });
    if (!result.ok) {
      const status = result.reason === 'forbidden' ? 403 : 400;
      serveJson(
        res,
        status,
        { error: result.reason },
        dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
      );
      return true;
    }
    serveJson(
      res,
      200,
      { ok: true },
      dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {}
    );
    return true;
  }

  const presMatch = url.pathname.match(
    /^\/api\/follow\/([^/]+)\/presentation$/
  );
  if (presMatch && req.method === 'GET') {
    const presentationId = presMatch[1];
    const lang = normalizeLang(url.searchParams.get('lang'));
    const state = await getFollowStateForPresentation(repoRoot, presentationId);
    if (state.status !== 'live') {
      serveJson(res, 200, {
        ...state,
        capabilities: computeAudienceCapabilitiesFromState(state, null),
        presentation: null,
      });
      return true;
    }
    const pres = await getPresentation(repoRoot, presentationId);
    if (!pres) return notFound(res);
    const meta = followMetaFromPresentation(pres);

    // If the requested language version is missing or incomplete, signal "translating".
    if (lang) {
      const hasVersion =
        pres?.i18n?.versions &&
        typeof pres.i18n.versions === 'object' &&
        !!pres.i18n.versions?.[lang];
      const srcLang = otherLang(lang);
      const missing =
        hasVersion
          ? computeMissingTranslation({
              source: pickVersion(pres, srcLang),
              target: pickVersion(pres, lang),
            }).missingCount
          : null;
      if (!hasVersion || (typeof missing === 'number' && missing > 0)) {
        serveJson(res, 200, {
          ...state,
          status: 'translating',
          lang,
          meta,
          missing: typeof missing === 'number' ? missing : null,
          job:
            pres?.i18n?.translation?.[lang] &&
            typeof pres.i18n.translation[lang] === 'object'
              ? pres.i18n.translation[lang]
              : null,
          capabilities: computeAudienceCapabilitiesFromState({
            ...state,
            status: 'translating',
          }, pres),
          presentation: null,
        });
        return true;
      }
    }

    const picked = pickPresentationForLang(pres, lang);
    serveJson(res, 200, {
      ...state,
      lang: lang || null,
      meta,
      capabilities: computeAudienceCapabilitiesFromState(state, pres),
      presentation: {
        id: picked.id,
        title: picked.title,
        theme: picked.theme,
        slides: Array.isArray(picked.slides) ? picked.slides : [],
      },
    });
    return true;
  }

  const eventsMatch = url.pathname.match(
    /^\/api\/follow\/([^/]+)\/events$/
  );
  if (eventsMatch && req.method === 'GET') {
    const presentationId = eventsMatch[1];

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('\n');

    let detach = null;
    let currentSessionId = '';
    let stopped = false;

    const cleanup = () => {
      stopped = true;
      if (typeof detach === 'function') {
        try {
          detach();
        } catch {}
      }
      detach = null;
      currentSessionId = '';
    };

    const tick = async () => {
      if (stopped) return;
      const state = await getFollowStateForPresentation(repoRoot, presentationId);
      const pres = await getPresentation(repoRoot, presentationId);
      sseWrite(res, {
        event: 'status',
        data: {
          ...state,
          capabilities: computeAudienceCapabilitiesFromState(state, pres),
        },
      });

      if (state.status === 'live' && state.sessionId) {
        if (state.sessionId !== currentSessionId) {
          if (typeof detach === 'function') {
            try {
              detach();
            } catch {}
          }
          detach = null;
          currentSessionId = state.sessionId;
          // This will also emit an initial `state` event.
          detach = await attachSessionSseClient(repoRoot, state.sessionId, res);
        }
      } else {
        if (typeof detach === 'function') {
          try {
            detach();
          } catch {}
        }
        detach = null;
        currentSessionId = '';
      }
    };

    // Initial tick + periodic re-resolution (allows switching to a new live session).
    tick().catch(() => {});
    const tid = setInterval(() => {
      tick().catch(() => {});
    }, 4000);
    tid.unref?.();

    res.on?.('close', () => {
      try {
        clearInterval(tid);
      } catch {}
      cleanup();
    });
    res.on?.('finish', () => {
      try {
        clearInterval(tid);
      } catch {}
      cleanup();
    });

    return true;
  }

  return false;
}


