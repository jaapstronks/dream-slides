import { createPresentation } from '../../../storage/presentations.js';
import { json, serveJson } from '../../../utils/http.js';

export async function handlePresentationsCreate({ repoRoot, req, res, authedUser } = {}) {
  const body = await json(req);
  const created = await createPresentation(repoRoot, {
    ...body,
    ownerEmail: authedUser?.email || null,
  });
  serveJson(res, 201, created);
  return true;
}


