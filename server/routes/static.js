import path from 'node:path';
import { notFound, serveFile } from '../utils/http.js';

export async function handleStatic({ req, res, url, clientDir, sharedPublicDirs }) {
  // Serve known static dirs
  for (const { urlPrefix, dir } of sharedPublicDirs) {
    if (url.pathname.startsWith(urlPrefix)) {
      const rel = url.pathname.slice(urlPrefix.length);
      const fsPath = path.join(dir, rel);
      return serveFile(res, fsPath);
    }
  }

  // App routes
  if (url.pathname === '/' || url.pathname === '/index.html') {
    return serveFile(res, path.join(clientDir, 'index.html'));
  }
  if (url.pathname === '/login') {
    return serveFile(res, path.join(clientDir, 'index.html'));
  }
  if (url.pathname.startsWith('/app') || url.pathname.startsWith('/present')) {
    return serveFile(res, path.join(clientDir, 'index.html'));
  }

  return notFound(res);
}


