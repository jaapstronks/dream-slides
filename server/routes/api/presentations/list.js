import { listPresentations } from '../../../storage/presentations.js';
import { serveJson } from '../../../utils/http.js';
import { normalizePresentationScope } from '../../../utils/presentation-authz.js';

function normalizeEmail(e) {
  const s = String(e || '').trim().toLowerCase();
  return s || null;
}

// Filter for what appears in a user's collection (not authorization).
// A presentation belongs in a user's collection if they own it or it's workspace-shared.
function belongsInCollection({ user, pres } = {}) {
  if (!pres || typeof pres !== 'object') return false;
  const scope = normalizePresentationScope(pres?.scope);
  if (scope === 'workspace') return true;
  const userEmail = normalizeEmail(user?.email);
  if (!userEmail) return false;
  const owner = normalizeEmail(pres?.ownerEmail);
  return owner && owner === userEmail;
}

export async function handlePresentationsList({ repoRoot, res, authedUser } = {}) {
  const list = await listPresentations(repoRoot);
  // When auth is disabled, `authedUser` can be null. In that mode we show all.
  if (!authedUser) {
    serveJson(res, 200, list);
    return true;
  }
  // Filter to show only the user's own presentations + workspace presentations.
  // Admin status doesn't change what appears in their collection.
  serveJson(res, 200, list.filter((p) => belongsInCollection({ user: authedUser, pres: p })));
  return true;
}


