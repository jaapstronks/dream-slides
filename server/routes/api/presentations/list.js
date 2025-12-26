import { listPresentations } from '../../../storage/presentations.js';
import { serveJson } from '../../../utils/http.js';
import { canReadPresentation } from '../../../utils/presentation-authz.js';

export async function handlePresentationsList({ repoRoot, res, authedUser } = {}) {
  const list = await listPresentations(repoRoot);
  // When auth is disabled, `authedUser` can be null. In that mode we show all.
  if (!authedUser) {
    serveJson(res, 200, list);
    return true;
  }
  if (authedUser?.isAdmin) {
    serveJson(res, 200, list);
    return true;
  }
  serveJson(res, 200, list.filter((p) => canReadPresentation({ user: authedUser, pres: p })));
  return true;
}


