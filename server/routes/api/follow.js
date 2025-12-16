import { serveJson, notFound } from '../../utils/http.js';
import {
  attachSessionSseClient,
  getFollowStateForPresentation,
} from '../../storage/present-sessions.js';
import { getPresentation } from '../../storage/presentations.js';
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

export async function handleFollowPublic({ repoRoot, req, res, url }) {
  const stateMatch = url.pathname.match(/^\/api\/follow\/([^/]+)\/state$/);
  if (stateMatch && req.method === 'GET') {
    const presentationId = stateMatch[1];
    const state = await getFollowStateForPresentation(repoRoot, presentationId);
    serveJson(res, 200, state);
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
      serveJson(res, 200, { ...state, presentation: null });
      return true;
    }
    const pres = await getPresentation(repoRoot, presentationId);
    if (!pres) return notFound(res);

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
          missing: typeof missing === 'number' ? missing : null,
          job:
            pres?.i18n?.translation?.[lang] &&
            typeof pres.i18n.translation[lang] === 'object'
              ? pres.i18n.translation[lang]
              : null,
          presentation: null,
        });
        return true;
      }
    }

    const picked = pickPresentationForLang(pres, lang);
    serveJson(res, 200, {
      ...state,
      lang: lang || null,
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
      sseWrite(res, { event: 'status', data: state });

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


