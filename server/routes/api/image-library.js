import {
  createImageLibraryItem,
  deleteImageLibraryItem,
  getImageLibraryItem,
  listImageLibrary,
  updateImageLibraryItem,
} from '../../storage/image-library.js';
import {
  json,
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../utils/http.js';
import { getFeatureFlags } from '../../config/feature-flags.js';

export async function handleImageLibrary({ repoRoot, req, res, url, authedUser }) {
  const flags = getFeatureFlags();

  // Shared image library (shared across users)
  if (url.pathname === '/api/image-library') {
    if (req.method === 'GET') {
      const items = await listImageLibrary(repoRoot);
      serveJson(res, 200, { items });
      return true;
    }
    if (req.method === 'POST') {
      // Demo stance: keep the library read-only (curated) to avoid abuse.
      if (flags.demoMode) return methodNotAllowed(res, ['GET']);
      if (!authedUser?.isAdmin) return unauthorized(res, 'Admin required');
      const body = await json(req);
      const created = await createImageLibraryItem(repoRoot, body);
      serveJson(res, 201, created);
      return true;
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const imgLibMatch = url.pathname.match(/^\/api\/image-library\/([^/]+)$/);
  if (imgLibMatch) {
    const imageId = imgLibMatch[1];
    if (req.method === 'GET') {
      const item = await getImageLibraryItem(repoRoot, imageId);
      if (!item) return notFound(res);
      serveJson(res, 200, item);
      return true;
    }
    if (req.method === 'PUT') {
      if (flags.demoMode) return methodNotAllowed(res, ['GET']);
      if (!authedUser?.isAdmin) return unauthorized(res, 'Admin required');
      const body = await json(req);
      const updated = await updateImageLibraryItem(repoRoot, imageId, body);
      if (!updated) return notFound(res);
      serveJson(res, 200, updated);
      return true;
    }
    if (req.method === 'DELETE') {
      if (flags.demoMode) return methodNotAllowed(res, ['GET']);
      if (!authedUser?.isAdmin) return unauthorized(res, 'Admin required');
      const ok = await deleteImageLibraryItem(repoRoot, imageId);
      if (!ok) return notFound(res);
      serveJson(res, 200, { ok: true });
      return true;
    }
    return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
  }

  return false;
}










