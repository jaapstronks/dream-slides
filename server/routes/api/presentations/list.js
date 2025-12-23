import { listPresentations } from '../../../storage/presentations.js';
import { serveJson } from '../../../utils/http.js';

export async function handlePresentationsList({ repoRoot, res, authedUser } = {}) {
  const list = await listPresentations(repoRoot);
  if (!authedUser?.isAdmin) {
    const email = String(authedUser?.email || '').toLowerCase();
    return serveJson(
      res,
      200,
      list.filter(
        (p) => p?.scope === 'workspace' || (p.ownerEmail && p.ownerEmail === email)
      )
    );
  }
  serveJson(res, 200, list);
  return true;
}


