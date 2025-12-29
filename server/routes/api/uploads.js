import { saveUploadFromDataUrl } from '../../storage/uploads.js';
import { badRequest, json, serveJson } from '../../utils/http.js';

export async function handleUploads({ repoRoot, req, res, url }) {
  // Uploads
  if (url.pathname === '/api/uploads' && req.method === 'POST') {
    const body = await json(req);
    const { dataUrl, originalName } = body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      return badRequest(
        res,
        'Expected { dataUrl: "data:<mime>;base64,..." }'
      );
    }
    const saved = await saveUploadFromDataUrl(
      repoRoot,
      dataUrl,
      originalName
    );
    serveJson(res, 201, saved);
    return true;
  }
  return false;
}



















