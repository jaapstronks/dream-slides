const LOCK_TTL_MS = 2 * 60 * 1000;

// In-process advisory locks. This is intentionally ephemeral:
// - avoids extra dependencies
// - TTL makes stale locks self-heal
// - optimistic concurrency remains the real safety net
const locks = new Map(); // presentationId -> lock

function nowMs() {
  return Date.now();
}

function norm(s) {
  const v = String(s || '').trim();
  return v || '';
}

function cleanupExpired() {
  const t = nowMs();
  for (const [pid, lock] of locks.entries()) {
    if (!lock) {
      locks.delete(pid);
      continue;
    }
    if (Number(lock.expiresAtMs || 0) <= t) {
      locks.delete(pid);
    }
  }
}

export function getPresentationLock(presentationId) {
  cleanupExpired();
  const pid = norm(presentationId);
  if (!pid) return null;
  const lock = locks.get(pid);
  if (!lock) return null;
  return {
    presentationId: pid,
    holderEmail: lock.holderEmail || null,
    holderName: lock.holderName || null,
    acquiredAt: lock.acquiredAt,
    refreshedAt: lock.refreshedAt,
    expiresAt: lock.expiresAt,
  };
}

export function acquirePresentationLock(presentationId, { email, name } = {}) {
  cleanupExpired();
  const pid = norm(presentationId);
  const holderEmail = norm(email).toLowerCase();
  const holderName = norm(name);
  if (!pid || !holderEmail) {
    return { ok: false, reason: 'invalid' };
  }

  const existing = locks.get(pid);
  const t = nowMs();
  if (existing && existing.holderEmail && existing.holderEmail !== holderEmail) {
    return {
      ok: false,
      reason: 'held',
      lock: getPresentationLock(pid),
    };
  }

  const isoNow = new Date(t).toISOString();
  const expiresAtMs = t + LOCK_TTL_MS;
  const lock = existing
    ? {
        ...existing,
        holderEmail,
        holderName: holderName || existing.holderName || holderEmail,
        refreshedAt: isoNow,
        expiresAt: new Date(expiresAtMs).toISOString(),
        expiresAtMs,
      }
    : {
        holderEmail,
        holderName: holderName || holderEmail,
        acquiredAt: isoNow,
        refreshedAt: isoNow,
        expiresAt: new Date(expiresAtMs).toISOString(),
        expiresAtMs,
      };
  locks.set(pid, lock);
  return { ok: true, lock: getPresentationLock(pid) };
}

export function refreshPresentationLock(presentationId, { email } = {}) {
  cleanupExpired();
  const pid = norm(presentationId);
  const holderEmail = norm(email).toLowerCase();
  if (!pid || !holderEmail) return { ok: false, reason: 'invalid' };
  const existing = locks.get(pid);
  if (!existing) return { ok: false, reason: 'missing' };
  if (existing.holderEmail !== holderEmail)
    return { ok: false, reason: 'held', lock: getPresentationLock(pid) };

  const t = nowMs();
  const isoNow = new Date(t).toISOString();
  const expiresAtMs = t + LOCK_TTL_MS;
  existing.refreshedAt = isoNow;
  existing.expiresAt = new Date(expiresAtMs).toISOString();
  existing.expiresAtMs = expiresAtMs;
  locks.set(pid, existing);
  return { ok: true, lock: getPresentationLock(pid) };
}

export function releasePresentationLock(presentationId, { email } = {}) {
  cleanupExpired();
  const pid = norm(presentationId);
  const holderEmail = norm(email).toLowerCase();
  if (!pid || !holderEmail) return { ok: false, reason: 'invalid' };
  const existing = locks.get(pid);
  if (!existing) return { ok: true, released: false };
  if (existing.holderEmail !== holderEmail)
    return { ok: false, reason: 'held', lock: getPresentationLock(pid) };
  locks.delete(pid);
  return { ok: true, released: true };
}











