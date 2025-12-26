import { sandboxEnabled } from '../config/sandbox.js';

function normalizeEmail(e) {
  const s = String(e || '').trim().toLowerCase();
  return s || null;
}

export function normalizePresentationScope(scope) {
  return scope === 'workspace' ? 'workspace' : 'private';
}

export function canReadPresentation({ user, pres } = {}) {
  if (!pres || typeof pres !== 'object') return false;
  if (user?.isAdmin) return true;
  const scope = normalizePresentationScope(pres?.scope);
  const userEmail = normalizeEmail(user?.email);
  if (!userEmail) return false;
  if (scope === 'workspace') return true;
  const owner = normalizeEmail(pres?.ownerEmail);
  if (owner && owner === userEmail) return true;

  // Legacy / local-dev back-compat:
  // When auth gets enabled after decks were created, older decks may be owned by "anonymous".
  // In non-sandbox mode we treat these as "unowned legacy" and allow any authenticated user
  // to access them (single-user local/dev stance).
  if (!sandboxEnabled() && (owner === 'anonymous' || !owner)) return true;

  return false;
}

export function canWritePresentation({ user, pres } = {}) {
  // Sandbox stance: workspace decks are curated seed decks and must be read-only for guests.
  const scope = normalizePresentationScope(pres?.scope);
  if (sandboxEnabled() && scope === 'workspace' && !user?.isAdmin) return false;

  // Phase 1 (non-sandbox): same as read (workspace users can collaborate).
  return canReadPresentation({ user, pres });
}

export function canDeletePresentation({ user, pres } = {}) {
  // Conservative: admin always; otherwise only the owner/creator can delete.
  if (user?.isAdmin) return true;
  const userEmail = normalizeEmail(user?.email);
  if (!userEmail) return false;
  const owner = normalizeEmail(pres?.ownerEmail);
  const createdBy = normalizeEmail(pres?.createdBy);
  return (owner && owner === userEmail) || (createdBy && createdBy === userEmail);
}

export function canChangePresentationScope({ user, pres, nextScope } = {}) {
  if (!pres || typeof pres !== 'object') return false;
  if (user?.isAdmin) return true;
  const userEmail = normalizeEmail(user?.email);
  if (!userEmail) return false;

  const from = normalizePresentationScope(pres?.scope);
  const to = normalizePresentationScope(nextScope);
  if (from === to) return true;

  // Sandbox stance: prevent user-to-user sharing. Guests can never move decks into (or out of) workspace scope.
  if (sandboxEnabled()) return false;

  // Phase 1: allow private -> workspace by owner/creator only.
  if (from === 'private' && to === 'workspace') {
    const owner = normalizeEmail(pres?.ownerEmail);
    const createdBy = normalizeEmail(pres?.createdBy);
    return (owner && owner === userEmail) || (createdBy && createdBy === userEmail);
  }

  // Workspace -> private is intentionally not supported for non-admin in Phase 1.
  return false;
}





