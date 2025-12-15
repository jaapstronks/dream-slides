import crypto from 'node:crypto';

const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const HEARTBEAT_MS = 15 * 1000;

/** @type {Map<string, any>} */
const sessions = new Map();

let cleanupTimerStarted = false;
function ensureCleanupTimer() {
  if (cleanupTimerStarted) return;
  cleanupTimerStarted = true;
  setInterval(() => {
    const now = Date.now();
    for (const [id, s] of sessions.entries()) {
      if (!s) {
        sessions.delete(id);
        continue;
      }
      const last = Number(s.lastActivityAt || 0) || 0;
      if (now - last <= TTL_MS) continue;
      try {
        closeSession(id, 'expired');
      } catch {
        sessions.delete(id);
      }
    }
  }, 60 * 1000).unref?.();
}

function newSessionId() {
  if (typeof crypto.randomUUID === 'function')
    return crypto.randomUUID();
  return crypto.randomBytes(16).toString('hex');
}

function nowState() {
  return { updatedAt: Date.now() };
}

export function createPresentSession({ presentationId }) {
  ensureCleanupTimer();
  const presId = String(presentationId || '').trim();
  // Enforce "one active presenter session per deck" (per presentationId).
  // Creating a new session replaces older ones.
  if (presId) {
    for (const [id, s] of sessions.entries()) {
      if (s?.presentationId === presId) {
        try {
          closeSession(id, 'replaced');
        } catch {
          sessions.delete(id);
        }
      }
    }
  }
  const sessionId = newSessionId();
  const s = {
    sessionId,
    presentationId: presId,
    state: {
      slideId: '',
      slideIndex: 0,
      ...nowState(),
    },
    controlEnabled: false,
    lastActivityAt: Date.now(),
    clients: new Set(),
    heartbeatTimers: new Map(),
  };
  sessions.set(sessionId, s);
  return {
    sessionId,
    joinPath: `/notes/${sessionId}`,
  };
}

export function getPresentSession(sessionId) {
  return sessions.get(String(sessionId || '')) || null;
}

export function touchPresentSession(sessionId) {
  const s = getPresentSession(sessionId);
  if (!s) return null;
  s.lastActivityAt = Date.now();
  return s;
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

function sseComment(res, comment) {
  if (!res?.writable || res.writableEnded) return;
  res.write(`: ${String(comment || '').replace(/\n/g, ' ')}\n\n`);
}

export function attachSessionSseClient(sessionId, res) {
  const s = touchPresentSession(sessionId);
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

function broadcast(sessionId, event, data) {
  const s = touchPresentSession(sessionId);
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

export function updatePresentSessionState(sessionId, nextState) {
  const s = touchPresentSession(sessionId);
  if (!s) return null;
  const slideId =
    typeof nextState?.slideId === 'string'
      ? nextState.slideId
      : '';
  const slideIndex = Number(nextState?.slideIndex || 0) || 0;
  const updatedAt =
    Number(nextState?.updatedAt || 0) || Date.now();
  s.state = { slideId, slideIndex, updatedAt };
  broadcast(sessionId, 'state', s.state);
  return s.state;
}

export function setPresentSessionControlEnabled(
  sessionId,
  enabled
) {
  const s = touchPresentSession(sessionId);
  if (!s) return null;
  s.controlEnabled = !!enabled;
  broadcast(sessionId, 'controlEnabled', {
    controlEnabled: !!s.controlEnabled,
    updatedAt: Date.now(),
  });
  return { controlEnabled: !!s.controlEnabled };
}

export function sendPresentSessionControlCommand(
  sessionId,
  cmd
) {
  const s = touchPresentSession(sessionId);
  if (!s) return { ok: false, reason: 'not_found' };
  if (!s.controlEnabled)
    return { ok: false, reason: 'disabled' };

  const action =
    typeof cmd?.action === 'string' ? cmd.action : '';
  if (action !== 'next' && action !== 'prev' && action !== 'goto')
    return { ok: false, reason: 'bad_action' };

  const payload = {
    action,
    slideIndex:
      action === 'goto'
        ? Number(cmd?.slideIndex ?? NaN)
        : undefined,
    updatedAt: Date.now(),
  };
  if (action === 'goto' && !Number.isFinite(payload.slideIndex))
    return { ok: false, reason: 'bad_slideIndex' };

  broadcast(sessionId, 'control', payload);
  return { ok: true };
}

export function closeSession(sessionId, reason = 'closed') {
  const s = getPresentSession(sessionId);
  if (!s) return false;
  for (const res of Array.from(s.clients)) {
    try {
      sseWrite(res, { event: 'close', data: { reason } });
    } catch {}
    try {
      res.end?.();
    } catch {}
  }
  for (const tid of s.heartbeatTimers.values()) {
    try {
      clearInterval(tid);
    } catch {}
  }
  sessions.delete(sessionId);
  return true;
}


