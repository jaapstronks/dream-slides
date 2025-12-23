import { broadcast, getSessionSync, touchSessionSync } from './sse.js';

export function setPresentSessionControlEnabled(repoRoot, sessionId, enabled) {
  // Keep sync API surface (called on user interaction)
  const s = getSessionSync(sessionId);
  if (!s) return null;
  s.controlEnabled = !!enabled;
  touchSessionSync(s);
  broadcast(repoRoot, sessionId, 'controlEnabled', {
    controlEnabled: !!s.controlEnabled,
    updatedAt: Date.now(),
  }).catch(() => {});
  return { controlEnabled: !!s.controlEnabled };
}

export function sendPresentSessionControlCommand(repoRoot, sessionId, cmd) {
  const s = getSessionSync(sessionId);
  if (!s) return { ok: false, reason: 'not_found' };
  touchSessionSync(s);
  if (!s.controlEnabled) return { ok: false, reason: 'disabled' };

  const action = typeof cmd?.action === 'string' ? cmd.action : '';
  if (action !== 'next' && action !== 'prev' && action !== 'goto')
    return { ok: false, reason: 'bad_action' };

  const payload = {
    action,
    slideIndex: action === 'goto' ? Number(cmd?.slideIndex ?? NaN) : undefined,
    updatedAt: Date.now(),
  };
  if (action === 'goto' && !Number.isFinite(payload.slideIndex))
    return { ok: false, reason: 'bad_slideIndex' };

  broadcast(repoRoot, sessionId, 'control', payload).catch(() => {});
  return { ok: true };
}


