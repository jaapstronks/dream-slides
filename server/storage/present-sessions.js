import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sseComment, sseWrite } from '../utils/sse.js';
import { createFollowCode } from './follow-codes.js';

const TTL_MS = 24 * 60 * 60 * 1000; // ~1 day
const HEARTBEAT_MS = 15 * 1000;
const LIVE_WINDOW_MS =
  Math.max(
    60_000,
    Number(process.env.PRESENT_LIVE_WINDOW_MS || 0) || 15 * 60 * 1000
  ); // considered "live" if presenter updated recently

/** @type {Map<string, any>} */
const sessions = new Map();
const loadedRoots = new Set();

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

function sessionsDir(repoRoot) {
  return path.join(repoRoot, 'server', 'data', 'present-sessions');
}

function sessionFile(repoRoot, sessionId) {
  return path.join(sessionsDir(repoRoot), `${sessionId}.json`);
}

function isExpired(s) {
  const last = Number(s?.lastActivityAt || 0) || 0;
  if (!last) return true;
  return Date.now() - last > TTL_MS;
}

function serializeSession(s) {
  return {
    sessionId: s.sessionId,
    presentationId: s.presentationId,
    state: s.state,
    controlEnabled: !!s.controlEnabled,
    followCodes: s.followCodes || {},
    createdAt: Number(s.createdAt || 0) || Date.now(),
    lastActivityAt: Number(s.lastActivityAt || 0) || Date.now(),
  };
}

async function writeSessionToDisk(s) {
  const repoRoot = s?.repoRoot;
  if (!repoRoot || !s?.sessionId) return;
  const dir = sessionsDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(
    dir,
    `${s.sessionId}.${crypto.randomUUID()}.tmp`
  );
  await fs.writeFile(
    tmp,
    JSON.stringify(serializeSession(s), null, 2),
    'utf8'
  );
  await fs.rename(tmp, sessionFile(repoRoot, s.sessionId));
}

function schedulePersist(s) {
  if (!s) return;
  if (s.persistTimer) clearTimeout(s.persistTimer);
  s.persistTimer = setTimeout(() => {
    s.persistTimer = null;
    writeSessionToDisk(s).catch(() => {});
  }, 600);
  s.persistTimer.unref?.();
}

async function loadSessionsFromDisk(repoRoot) {
  const root = String(repoRoot || '');
  if (!root || loadedRoots.has(root)) return;
  loadedRoots.add(root);

  const dir = sessionsDir(root);
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const full = path.join(dir, f);
    try {
      const raw = await fs.readFile(full, 'utf8');
      const data = JSON.parse(raw);
      if (!data?.sessionId || !data?.presentationId) continue;
      const s = {
        sessionId: String(data.sessionId),
        presentationId: String(data.presentationId),
        state: data.state || {
          slideId: '',
          slideIndex: 0,
          updatedAt: Date.now(),
        },
        controlEnabled: !!data.controlEnabled,
        followCodes: data.followCodes || {},
        createdAt: Number(data.createdAt || 0) || Date.now(),
        lastActivityAt:
          Number(data.lastActivityAt || 0) || Date.now(),
        repoRoot: root,
        clients: new Set(),
        heartbeatTimers: new Map(),
        persistTimer: null,
      };
      // Back-compat: older sessions had no step state.
      s.state = s.state && typeof s.state === 'object' ? s.state : {};
      if (typeof s.state.slideId !== 'string') s.state.slideId = '';
      s.state.slideIndex = Number(s.state.slideIndex || 0) || 0;
      s.state.updatedAt = Number(s.state.updatedAt || 0) || Date.now();
      s.state.stepIdx = Math.max(0, Number(s.state.stepIdx || 0) || 0);
      if (typeof s.state.stepParagraphs !== 'boolean')
        s.state.stepParagraphs = false;
      if (typeof s.state.slideType !== 'string') s.state.slideType = '';
      if (isExpired(s)) {
        try {
          await fs.unlink(full);
        } catch {}
        continue;
      }
      sessions.set(s.sessionId, s);
    } catch {
      // ignore bad files
    }
  }
}

function newSessionId() {
  if (typeof crypto.randomUUID === 'function')
    return crypto.randomUUID();
  return crypto.randomBytes(16).toString('hex');
}

function nowState() {
  return {
    updatedAt: Date.now(),
    stepIdx: 0,
    stepParagraphs: false,
    slideType: '',
  };
}

export async function createPresentSession(repoRoot, { presentationId }) {
  ensureCleanupTimer();
  await loadSessionsFromDisk(repoRoot);
  const presId = String(presentationId || '').trim();
  if (!presId) return null;

  // Reuse existing session for this deck if still active.
  for (const s of sessions.values()) {
    if (s?.presentationId !== presId) continue;
    if (isExpired(s)) {
      try {
        closeSession(s.sessionId, 'expired');
      } catch {}
      continue;
    }
    s.lastActivityAt = Date.now();
    schedulePersist(s);
    return {
      sessionId: s.sessionId,
      joinPath: `/notes/${s.sessionId}`,
      followCodes: s.followCodes || {},
    };
  }

  const sessionId = newSessionId();
  
  // Generate follow codes for both languages
  const followCodes = {};
  try {
    const nlFollowUrl = `/follow/${encodeURIComponent(presId)}?lang=nl`;
    const enFollowUrl = `/follow/${encodeURIComponent(presId)}?lang=en-GB`;
    
    followCodes.nl = await createFollowCode(repoRoot, nlFollowUrl);
    followCodes.en = await createFollowCode(repoRoot, enFollowUrl);
    
    console.log(`[Follow Codes] Generated for presentation ${presId}:`, {
      nl: followCodes.nl,
      en: followCodes.en
    });
  } catch (error) {
    // If code generation fails, continue without codes
    console.error('Failed to generate follow codes:', error);
  }
  
  const s = {
    sessionId,
    presentationId: presId,
    state: {
      slideId: '',
      slideIndex: 0,
      ...nowState(),
    },
    controlEnabled: false,
    followCodes,
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
    repoRoot,
    clients: new Set(),
    heartbeatTimers: new Map(),
    persistTimer: null,
  };
  sessions.set(sessionId, s);
  schedulePersist(s);
  return {
    sessionId,
    joinPath: `/notes/${sessionId}`,
    followCodes,
  };
}

export async function getPresentSession(repoRoot, sessionId) {
  await loadSessionsFromDisk(repoRoot);
  return sessions.get(String(sessionId || '')) || null;
}

export async function findMostRecentSessionForPresentation(
  repoRoot,
  presentationId
) {
  await loadSessionsFromDisk(repoRoot);
  const pid = String(presentationId || '').trim();
  if (!pid) return null;
  let best = null;
  let bestTs = -1;
  for (const s of sessions.values()) {
    if (!s || s.presentationId !== pid) continue;
    const ts = Number(s?.state?.updatedAt || 0) || Number(s?.createdAt || 0) || 0;
    if (ts > bestTs) {
      bestTs = ts;
      best = s;
    }
  }
  return best;
}

export async function getFollowStateForPresentation(
  repoRoot,
  presentationId,
  { liveWindowMs = LIVE_WINDOW_MS } = {}
) {
  await loadSessionsFromDisk(repoRoot);
  const pid = String(presentationId || '').trim();
  if (!pid)
    return {
      status: 'not_found',
      presentationId: '',
      sessionId: '',
      slideId: '',
      slideIndex: 0,
      updatedAt: 0,
    };

  let foundAny = false;
  let best = null;
  let bestTs = -1;
  for (const s of sessions.values()) {
    if (!s || s.presentationId !== pid) continue;
    foundAny = true;
    const ts = Number(s?.state?.updatedAt || 0) || Number(s?.createdAt || 0) || 0;
    if (ts > bestTs) {
      bestTs = ts;
      best = s;
    }
  }

  if (!best) {
    return {
      status: foundAny ? 'ended' : 'not_started',
      presentationId: pid,
      sessionId: '',
      slideId: '',
      slideIndex: 0,
      updatedAt: 0,
    };
  }

  const updatedAt = Number(best?.state?.updatedAt || 0) || 0;
  const now = Date.now();
  const isLive = updatedAt && now - updatedAt <= Math.max(10_000, Number(liveWindowMs || 0) || LIVE_WINDOW_MS);

  return {
    status: isLive ? 'live' : foundAny ? 'ended' : 'not_started',
    presentationId: pid,
    sessionId: best.sessionId,
    slideId: String(best?.state?.slideId || ''),
    slideIndex: Number(best?.state?.slideIndex || 0) || 0,
    slideType: String(best?.state?.slideType || ''),
    stepIdx: Math.max(0, Number(best?.state?.stepIdx || 0) || 0),
    stepParagraphs: !!best?.state?.stepParagraphs,
    updatedAt,
  };
}

export async function touchPresentSession(repoRoot, sessionId) {
  const s = await getPresentSession(repoRoot, sessionId);
  if (!s) return null;
  s.lastActivityAt = Date.now();
  schedulePersist(s);
  return s;
}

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

async function broadcast(repoRoot, sessionId, event, data) {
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

export async function notifyPresentSessionInteractionState(
  repoRoot,
  sessionId,
  interactionState
) {
  const sid = String(sessionId || '').trim();
  if (!sid) return false;
  return broadcast(repoRoot, sid, 'interactionState', {
    ...(interactionState && typeof interactionState === 'object'
      ? interactionState
      : {}),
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

export async function updatePresentSessionState(
  repoRoot,
  sessionId,
  nextState
) {
  const s = await touchPresentSession(repoRoot, sessionId);
  if (!s) return null;
  const slideId =
    typeof nextState?.slideId === 'string'
      ? nextState.slideId
      : '';
  const slideIndex = Number(nextState?.slideIndex || 0) || 0;
  const slideType =
    typeof nextState?.slideType === 'string'
      ? nextState.slideType
      : '';
  const stepIdx = Math.max(0, Number(nextState?.stepIdx || 0) || 0);
  const stepParagraphs =
    typeof nextState?.stepParagraphs === 'boolean'
      ? nextState.stepParagraphs
      : !!s.state?.stepParagraphs;
  const updatedAt =
    Number(nextState?.updatedAt || 0) || Date.now();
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

export function setPresentSessionControlEnabled(
  repoRoot,
  sessionId,
  enabled
) {
  // Keep sync API surface (called on user interaction)
  const s = sessions.get(String(sessionId || '')) || null;
  if (!s) return null;
  s.controlEnabled = !!enabled;
  s.lastActivityAt = Date.now();
  schedulePersist(s);
  broadcast(repoRoot, sessionId, 'controlEnabled', {
    controlEnabled: !!s.controlEnabled,
    updatedAt: Date.now(),
  }).catch(() => {});
  return { controlEnabled: !!s.controlEnabled };
}

export function sendPresentSessionControlCommand(
  repoRoot,
  sessionId,
  cmd
) {
  const s = sessions.get(String(sessionId || '')) || null;
  if (!s) return { ok: false, reason: 'not_found' };
  s.lastActivityAt = Date.now();
  schedulePersist(s);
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

  broadcast(repoRoot, sessionId, 'control', payload).catch(() => {});
  return { ok: true };
}

export function closeSession(sessionId, reason = 'closed') {
  const s = sessions.get(String(sessionId || '')) || null;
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
  if (s.persistTimer) {
    try {
      clearTimeout(s.persistTimer);
    } catch {}
  }
  sessions.delete(sessionId);
  if (s.repoRoot) {
    fs.unlink(sessionFile(s.repoRoot, sessionId)).catch(() => {});
  }
  return true;
}




