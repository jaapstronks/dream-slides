import { getFollowStateForPresentation } from '../../../storage/present-sessions.js';
import { getPresentation } from '../../../storage/presentations.js';
import {
  attachQuestionsSseClient,
  ensureQuestionsSession,
} from '../../../storage/questions.js';
import { sseWrite } from '../../../utils/sse.js';
import {
  computeAudienceCapabilitiesFromState,
  ensureQaDeviceCookie,
  writeSseHeaders,
} from './helpers.js';

export async function handleFollowQuestionsEvents(
  { repoRoot, req, res },
  presentationId
) {
  if (req.method !== 'GET') return false;

  const dev = ensureQaDeviceCookie(req);
  writeSseHeaders(res, dev.setCookie ? { 'Set-Cookie': dev.setCookie } : {});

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
      data: { ...state, capabilities: caps },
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













