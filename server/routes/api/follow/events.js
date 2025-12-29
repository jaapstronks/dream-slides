import { getFollowStateForPresentation, attachSessionSseClient } from '../../../storage/present-sessions.js';
import { getPresentation } from '../../../storage/presentations.js';
import { sseWrite } from '../../../utils/sse.js';
import { computeAudienceCapabilitiesFromState, writeSseHeaders } from './helpers.js';

export async function handleFollowEvents({ repoRoot, req, res }, presentationId) {
  if (req.method !== 'GET') return false;

  writeSseHeaders(res);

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
      data: { ...state, capabilities: computeAudienceCapabilitiesFromState(state, pres) },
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













