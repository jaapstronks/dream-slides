import { badRequest } from '../../utils/http.js';
import { handlePresentationsList } from './presentations/list.js';
import { handlePresentationsCreate } from './presentations/create.js';
import { handlePresentationsImportJson } from './presentations/import-json.js';
import { handlePresentationScope } from './presentations/scope.js';
import { handlePresentationItem } from './presentations/presentation.js';
import { handlePresentationDuplicate } from './presentations/duplicate.js';
import { handlePresentationDescriptionGenerate } from './presentations/description.js';
import { handlePresentationTranslateFields } from './presentations/translate-fields.js';
import { handlePresentationTranslateMissing } from './presentations/translate-missing.js';
import { handlePresentationTranslate } from './presentations/translate.js';
import { handlePresentationVersions } from './presentations/versions.js';
import { handlePresentationRestoreVersion } from './presentations/restore.js';
import {
  handlePresentationLockAcquire,
  handlePresentationLockRefresh,
  handlePresentationLockRelease,
  handlePresentationLockStatus,
} from './presentations/locks.js';

export async function handlePresentations({
  repoRoot,
  req,
  res,
  url,
  authedUser,
}) {
  if (url.pathname === '/api/presentations' && req.method === 'GET') {
    return handlePresentationsList({ repoRoot, req, res, url, authedUser });
  }

  // Translate a set of arbitrary fields (key -> string). Used for slide-level preview/apply in editor.
  const translateFieldsMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/translate\/fields$/
  );
  if (translateFieldsMatch) {
    return handlePresentationTranslateFields(
      { repoRoot, req, res, url, authedUser },
      translateFieldsMatch[1]
    );
  }

  // Translate only missing (empty) fields into the other language (safe for manual edits).
  const translateMissingMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/translate\/missing$/
  );
  if (translateMissingMatch) {
    return handlePresentationTranslateMissing(
      { repoRoot, req, res, url, authedUser },
      translateMissingMatch[1]
    );
  }

  // Translate a presentation into the other supported language and store as an i18n version.
  const translateMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/translate$/
  );
  if (translateMatch) {
    return handlePresentationTranslate(
      { repoRoot, req, res, url, authedUser },
      translateMatch[1]
    );
  }

  const describeMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/description\/generate$/
  );
  if (describeMatch) {
    return handlePresentationDescriptionGenerate(
      { repoRoot, req, res, url, authedUser },
      describeMatch[1]
    );
  }

  if (url.pathname === '/api/presentations' && req.method === 'POST') {
    return handlePresentationsCreate({ repoRoot, req, res, url, authedUser });
  }

  // Import (portable JSON deck format)
  if (url.pathname === '/api/presentations/import/json' && req.method === 'POST') {
    return handlePresentationsImportJson({ repoRoot, req, res, url, authedUser });
  }

  const scopeMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/scope$/
  );
  if (scopeMatch) {
    return handlePresentationScope(
      { repoRoot, req, res, url, authedUser },
      scopeMatch[1]
    );
  }

  const dupMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/duplicate$/
  );
  if (dupMatch) {
    return handlePresentationDuplicate(
      { repoRoot, req, res, url, authedUser },
      dupMatch[1]
    );
  }

  const presMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)$/);
  if (presMatch) {
    return handlePresentationItem(
      { repoRoot, req, res, url, authedUser },
      presMatch[1]
    );
  }

  // Version history (snapshots)
  const versionsMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/versions$/
  );
  if (versionsMatch) {
    return handlePresentationVersions(
      { repoRoot, req, res, url, authedUser },
      versionsMatch[1]
    );
  }

  const restoreMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/versions\/([^/]+)\/restore$/
  );
  if (restoreMatch) {
    return handlePresentationRestoreVersion(
      { repoRoot, req, res, url, authedUser },
      restoreMatch[1],
      restoreMatch[2]
    );
  }

  // Presence / soft locks (advisory)
  const lockStatusMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock$/
  );
  if (lockStatusMatch) {
    return handlePresentationLockStatus(
      { repoRoot, req, res, url, authedUser },
      lockStatusMatch[1]
    );
  }

  const lockAcquireMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock\/acquire$/
  );
  if (lockAcquireMatch) {
    return handlePresentationLockAcquire(
      { repoRoot, req, res, url, authedUser },
      lockAcquireMatch[1]
    );
  }

  const lockRefreshMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock\/refresh$/
  );
  if (lockRefreshMatch) {
    return handlePresentationLockRefresh(
      { repoRoot, req, res, url, authedUser },
      lockRefreshMatch[1]
    );
  }

  const lockReleaseMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/lock\/release$/
  );
  if (lockReleaseMatch) {
    return handlePresentationLockRelease(
      { repoRoot, req, res, url, authedUser },
      lockReleaseMatch[1]
    );
  }

  // This module purposely does NOT handle export/publish routes.
  // Those live in `export.js` and `publish.js`.

  // Note: keep a tiny placeholder route for early "bad import" debugging.
  if (url.pathname === '/api/presentations/import' && req.method === 'POST') {
    return badRequest(res, 'Use /api/presentations/import/json');
  }

  return false;
}




