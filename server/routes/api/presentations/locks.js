import { getPresentation } from '../../../storage/presentations.js';
import {
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../../utils/http.js';
import {
  acquirePresentationLock,
  getPresentationLock,
  refreshPresentationLock,
  releasePresentationLock,
} from '../../../utils/presentation-locks.js';
import {
  canReadPresentation,
  canWritePresentation,
} from '../../../utils/presentation-authz.js';

export async function handlePresentationLockStatus(
  { repoRoot, req, res, authedUser } = {},
  id
) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  const pres = await getPresentation(repoRoot, id);
  if (!pres) return notFound(res);
  if (!canReadPresentation({ user: authedUser, pres })) return unauthorized(res);
  const lock = getPresentationLock(id);
  serveJson(res, 200, { ok: true, lock });
  return true;
}

export async function handlePresentationLockAcquire(
  { repoRoot, req, res, authedUser } = {},
  id
) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const pres = await getPresentation(repoRoot, id);
  if (!pres) return notFound(res);
  if (!canWritePresentation({ user: authedUser, pres })) return unauthorized(res);
  const result = acquirePresentationLock(id, {
    email: authedUser?.email,
    name: authedUser?.name,
  });
  serveJson(res, result.ok ? 200 : 409, result);
  return true;
}

export async function handlePresentationLockRefresh(
  { repoRoot, req, res, authedUser } = {},
  id
) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const pres = await getPresentation(repoRoot, id);
  if (!pres) return notFound(res);
  if (!canWritePresentation({ user: authedUser, pres })) return unauthorized(res);
  const result = refreshPresentationLock(id, { email: authedUser?.email });
  serveJson(res, result.ok ? 200 : 409, result);
  return true;
}

export async function handlePresentationLockRelease(
  { repoRoot, req, res, authedUser } = {},
  id
) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const pres = await getPresentation(repoRoot, id);
  if (!pres) return notFound(res);
  if (!canWritePresentation({ user: authedUser, pres })) return unauthorized(res);
  const result = releasePresentationLock(id, { email: authedUser?.email });
  serveJson(res, result.ok ? 200 : 409, result);
  return true;
}


