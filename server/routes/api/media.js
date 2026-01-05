import { getFeatureFlags } from '../../config/feature-flags.js';
import { json, methodNotAllowed, serveJson, unauthorized } from '../../utils/http.js';
import {
  createImageKitUploadAuth,
  getImageKitConfigFromEnv,
  ingestImageKitRemoteUrl,
  listImageKitFiles,
  patchImageKitFileDetails,
} from '../../media/imagekit.js';

export async function handleMedia({ req, res, url, authedUser }) {
  if (!url.pathname.startsWith('/api/media/')) return false;

  const flags = getFeatureFlags();

  // Status (no secrets)
  if (url.pathname === '/api/media/imagekit/status') {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const cfg = getImageKitConfigFromEnv();
    serveJson(res, 200, {
      configured: cfg.configured,
      issues: cfg.issues,
      warnings: cfg.warnings,
      uploadFolder: cfg.uploadFolder,
      tagPrefix: cfg.tagPrefix,
      metadataFields: cfg.metadataFields,
      recommendedNamedTransformations: [
        { id: 'deck_slide_full_2x', label: 'Slide (full) — 2x' },
        { id: 'deck_thumb_2x', label: 'Thumbnail — 2x' },
      ],
    });
    return true;
  }

  // List/search files
  if (url.pathname === '/api/media/imagekit/files') {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const q = url.searchParams.get('q') || '';
    const searchQuery = url.searchParams.get('searchQuery') || '';
    const limit = url.searchParams.get('limit') || '';
    const skip = url.searchParams.get('skip') || '';
    const out = await listImageKitFiles({
      q,
      searchQuery,
      limit: Number(limit || 48),
      skip: Number(skip || 0),
    });
    serveJson(res, 200, out);
    return true;
  }

  // Client upload auth (for browser direct upload to ImageKit)
  if (url.pathname === '/api/media/imagekit/upload-auth') {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    if (!authedUser) return unauthorized(res);
    if (flags.demoMode || flags.sandboxMode) return methodNotAllowed(res, ['GET']);
    const out = createImageKitUploadAuth();
    serveJson(res, 200, out);
    return true;
  }

  // PATCH details
  const detailsMatch = url.pathname.match(
    /^\/api\/media\/imagekit\/files\/([^/]+)\/details$/
  );
  if (detailsMatch) {
    if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH']);
    if (!authedUser) return unauthorized(res);
    if (flags.demoMode || flags.sandboxMode) return methodNotAllowed(res, ['GET']);
    const fileId = detailsMatch[1];
    const body = await json(req);
    const out = await patchImageKitFileDetails(fileId, body || {});
    serveJson(res, 200, out);
    return true;
  }

  // Ingest remote URL (server-side)
  if (url.pathname === '/api/media/imagekit/ingest') {
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
    if (!authedUser) return unauthorized(res);
    if (flags.demoMode || flags.sandboxMode) return methodNotAllowed(res, ['GET']);
    const body = await json(req);
    const out = await ingestImageKitRemoteUrl(body || {});
    serveJson(res, 200, out);
    return true;
  }

  return false;
}


