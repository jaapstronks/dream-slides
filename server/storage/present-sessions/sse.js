import { sseComment, sseWrite } from '../../utils/sse.js';
import { HEARTBEAT_MS } from './constants.js';
import { schedulePersist } from './disk.js';
import { sessions } from './state.js';
import { touchPresentSession } from './sessions.js';

export async function attachSessionSseClient(repoRoot, sessionId, res) {
  const s = await touchPresentSession(repoRoot, sessionId);
  if (!s) return null;

  s.clients.add(res);

  // Initial snapshot
  sseWrite(res, { event: 'state', data: s.state });
  sseWrite(res, {
    event: 'controlEnabled',
    data: { controlEnabled: !!s.controlEnabled, updatedAt: Date.now() },
  });

  // Heartbeats
  const tid = setInterval(() => {
    sseComment(res, 'heartbeat');
  }, HEARTBEAT_MS);
  s.heartbeatTimers.set(res, tid);

  const detach = () => {
    try {
      clearInterval(tid);
    } catch {}
    try {
      s.heartbeatTimers.delete(res);
    } catch {}
    try {
      s.clients.delete(res);
    } catch {}
  };

  res.on?.('close', detach);
  res.on?.('finish', detach);
  return detach;
}

export async function broadcast(repoRoot, sessionId, event, data) {
  const s = await touchPresentSession(repoRoot, sessionId);
  if (!s) return false;
  for (const res of Array.from(s.clients)) {
    try {
      sseWrite(res, { event, data });
    } catch {
      // Drop broken connections eagerly
      try {
        s.clients.delete(res);
      } catch {}
    }
  }
  return true;
}

export async function notifyPresentSessionInteractionState(repoRoot, sessionId, interactionState) {
  const sid = String(sessionId || '').trim();
  if (!sid) return false;
  return broadcast(repoRoot, sid, 'interactionState', {
    ...(interactionState && typeof interactionState === 'object' ? interactionState : {}),
    updatedAt: Date.now(),
  });
}

export function notifyPresentSessionDeckUpdated(
  repoRoot,
  sessionId,
  { presentationId = '', slideId = '', reason = 'deck_updated' } = {}
) {
  const sid = String(sessionId || '').trim();
  if (!sid) return { ok: false, reason: 'missing_sessionId' };
  const payload = {
    presentationId: String(presentationId || '').trim(),
    slideId: String(slideId || '').trim(),
    reason: String(reason || 'deck_updated'),
    updatedAt: Date.now(),
  };
  broadcast(repoRoot, sid, 'deckUpdated', payload).catch(() => {});
  return { ok: true };
}

export async function updatePresentSessionState(repoRoot, sessionId, nextState) {
  const s = await touchPresentSession(repoRoot, sessionId);
  if (!s) return null;
  const slideId = typeof nextState?.slideId === 'string' ? nextState.slideId : '';
  const slideIndex = Number(nextState?.slideIndex || 0) || 0;
  const slideType = typeof nextState?.slideType === 'string' ? nextState.slideType : '';
  const stepIdx = Math.max(0, Number(nextState?.stepIdx || 0) || 0);
  const stepParagraphs =
    typeof nextState?.stepParagraphs === 'boolean'
      ? nextState.stepParagraphs
      : !!s.state?.stepParagraphs;
  const updatedAt = Number(nextState?.updatedAt || 0) || Date.now();
  s.state = {
    slideId,
    slideIndex,
    slideType,
    stepIdx,
    stepParagraphs,
    updatedAt,
  };
  schedulePersist(s);
  broadcast(repoRoot, sessionId, 'state', s.state).catch(() => {});
  return s.state;
}

// Used by control module (sync surface). Kept here to avoid importing broadcast from main.
export function getSessionSync(sessionId) {
  return sessions.get(String(sessionId || '')) || null;
}

export function touchSessionSync(s) {
  if (!s) return;
  s.lastActivityAt = Date.now();
  schedulePersist(s);
}


