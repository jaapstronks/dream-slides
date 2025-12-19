import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const TTL_MS = 7 * 24 * 60 * 60 * 1000; // ~7 days
const HEARTBEAT_MS = 15 * 1000;

/** @type {Map<string, any>} */
const polls = new Map();
const loadedRoots = new Set();

let cleanupTimerStarted = false;
function ensureCleanupTimer() {
  if (cleanupTimerStarted) return;
  cleanupTimerStarted = true;
  setInterval(() => {
    const now = Date.now();
    for (const [id, p] of polls.entries()) {
      if (!p) {
        polls.delete(id);
        continue;
      }
      const last = Number(p.lastActivityAt || 0) || 0;
      if (!last || now - last > TTL_MS) {
        try {
          closePoll(id, 'expired');
        } catch {
          polls.delete(id);
        }
      }
    }
  }, 60 * 1000).unref?.();
}

function pollsDir(repoRoot) {
  return path.join(repoRoot, 'server', 'data', 'polls');
}

function pollFile(repoRoot, pollId) {
  return path.join(pollsDir(repoRoot), `${pollId}.json`);
}

function isExpired(p) {
  const last = Number(p?.lastActivityAt || 0) || 0;
  if (!last) return true;
  return Date.now() - last > TTL_MS;
}

function serializePoll(p) {
  return {
    pollId: p.pollId,
    counts: Array.isArray(p.counts) ? p.counts : [],
    voters: Array.from(p.voters || []),
    createdAt: Number(p.createdAt || 0) || Date.now(),
    lastActivityAt: Number(p.lastActivityAt || 0) || Date.now(),
  };
}

async function writePollToDisk(p) {
  const repoRoot = p?.repoRoot;
  if (!repoRoot || !p?.pollId) return;
  const dir = pollsDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${p.pollId}.${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(serializePoll(p), null, 2), 'utf8');
  await fs.rename(tmp, pollFile(repoRoot, p.pollId));
}

function schedulePersist(p) {
  if (!p) return;
  if (p.persistTimer) clearTimeout(p.persistTimer);
  p.persistTimer = setTimeout(() => {
    p.persistTimer = null;
    writePollToDisk(p).catch(() => {});
  }, 700);
  p.persistTimer.unref?.();
}

async function loadPollsFromDisk(repoRoot) {
  const root = String(repoRoot || '');
  if (!root || loadedRoots.has(root)) return;
  loadedRoots.add(root);

  const dir = pollsDir(root);
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const full = path.join(dir, f);
    try {
      const raw = await fs.readFile(full, 'utf8');
      const data = JSON.parse(raw);
      const pollId = String(data?.pollId || '').trim();
      if (!pollId) continue;
      const counts = Array.isArray(data?.counts)
        ? data.counts.map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0))
        : [];
      const voters = new Set(
        Array.isArray(data?.voters)
          ? data.voters.filter((v) => typeof v === 'string' && v.trim())
          : []
      );
      const p = {
        pollId,
        counts,
        voters,
        createdAt: Number(data?.createdAt || 0) || Date.now(),
        lastActivityAt: Number(data?.lastActivityAt || 0) || Date.now(),
        repoRoot: root,
        clients: new Set(),
        heartbeatTimers: new Map(),
        persistTimer: null,
      };
      if (isExpired(p)) {
        try {
          await fs.unlink(full);
        } catch {}
        continue;
      }
      polls.set(pollId, p);
    } catch {
      // ignore bad files
    }
  }
}

function clampOptionCount(n) {
  const v = Number(n ?? NaN);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(4, Math.floor(v)));
}

function ensureCountsLength(p, optionCount) {
  const n = clampOptionCount(optionCount);
  if (!Array.isArray(p.counts)) p.counts = [];
  if (p.counts.length === n) return;
  if (p.counts.length > n) p.counts = p.counts.slice(0, n);
  else {
    while (p.counts.length < n) p.counts.push(0);
  }
}

function sseWrite(res, { event, data } = {}) {
  if (!res?.writable || res.writableEnded) return;
  if (event) res.write(`event: ${event}\n`);
  if (data != null) {
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    res.write(`data: ${payload}\n`);
  }
  res.write('\n');
}

function sseComment(res, comment) {
  if (!res?.writable || res.writableEnded) return;
  res.write(`: ${String(comment || '').replace(/\n/g, ' ')}\n\n`);
}

async function touchPoll(repoRoot, pollId, optionCount) {
  ensureCleanupTimer();
  await loadPollsFromDisk(repoRoot);
  const id = String(pollId || '').trim();
  if (!id) return null;
  let p = polls.get(id) || null;
  if (p && isExpired(p)) {
    try {
      closePoll(id, 'expired');
    } catch {}
    p = null;
  }
  if (!p) {
    p = {
      pollId: id,
      counts: [],
      voters: new Set(),
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      repoRoot,
      clients: new Set(),
      heartbeatTimers: new Map(),
      persistTimer: null,
    };
    polls.set(id, p);
  }
  p.lastActivityAt = Date.now();
  ensureCountsLength(p, optionCount);
  schedulePersist(p);
  return p;
}

function resultsPayload(p) {
  const counts = Array.isArray(p?.counts) ? p.counts : [];
  const total = counts.reduce((a, b) => a + (Number(b) || 0), 0);
  return { counts, total, updatedAt: Date.now() };
}

async function broadcast(repoRoot, pollId, event, data, optionCount) {
  const p = await touchPoll(repoRoot, pollId, optionCount);
  if (!p) return false;
  for (const res of Array.from(p.clients)) {
    try {
      sseWrite(res, { event, data });
    } catch {
      try {
        p.clients.delete(res);
      } catch {}
    }
  }
  return true;
}

export async function getPollResults(repoRoot, pollId, optionCount) {
  const p = await touchPoll(repoRoot, pollId, optionCount);
  if (!p) return null;
  return resultsPayload(p);
}

export async function attachPollSseClient(repoRoot, pollId, res, optionCount) {
  const p = await touchPoll(repoRoot, pollId, optionCount);
  if (!p) return null;

  p.clients.add(res);
  sseWrite(res, { event: 'results', data: resultsPayload(p) });

  const tid = setInterval(() => {
    sseComment(res, 'heartbeat');
  }, HEARTBEAT_MS);
  p.heartbeatTimers.set(res, tid);

  const detach = () => {
    try {
      clearInterval(tid);
    } catch {}
    try {
      p.heartbeatTimers.delete(res);
    } catch {}
    try {
      p.clients.delete(res);
    } catch {}
  };
  res.on?.('close', detach);
  res.on?.('finish', detach);
  return detach;
}

export async function recordPollVote(
  repoRoot,
  pollId,
  { voterId, optionIndex, optionCount } = {}
) {
  const p = await touchPoll(repoRoot, pollId, optionCount);
  if (!p) return { ok: false, reason: 'not_found', results: null };
  const voter = typeof voterId === 'string' ? voterId.trim() : '';
  if (!voter) return { ok: false, reason: 'bad_voter', results: resultsPayload(p) };

  const idx = Number(optionIndex ?? NaN);
  if (!Number.isFinite(idx)) return { ok: false, reason: 'bad_option', results: resultsPayload(p) };
  const optCount = clampOptionCount(optionCount);
  if (idx < 0 || idx >= optCount)
    return { ok: false, reason: 'bad_option', results: resultsPayload(p) };

  if (p.voters.has(voter)) {
    return { ok: false, reason: 'already_voted', results: resultsPayload(p) };
  }
  p.voters.add(voter);
  ensureCountsLength(p, optCount);
  p.counts[idx] = (Number(p.counts[idx]) || 0) + 1;
  p.lastActivityAt = Date.now();
  schedulePersist(p);
  broadcast(repoRoot, pollId, 'results', resultsPayload(p), optCount).catch(() => {});
  return { ok: true, results: resultsPayload(p) };
}

export function closePoll(pollId, reason = 'closed') {
  const p = polls.get(String(pollId || '')) || null;
  if (!p) return false;
  for (const res of Array.from(p.clients)) {
    try {
      sseWrite(res, { event: 'close', data: { reason } });
    } catch {}
    try {
      res.end?.();
    } catch {}
  }
  for (const tid of p.heartbeatTimers.values()) {
    try {
      clearInterval(tid);
    } catch {}
  }
  if (p.persistTimer) {
    try {
      clearTimeout(p.persistTimer);
    } catch {}
  }
  polls.delete(pollId);
  if (p.repoRoot && p.pollId) {
    fs.unlink(pollFile(p.repoRoot, p.pollId)).catch(() => {});
  }
  return true;
}








