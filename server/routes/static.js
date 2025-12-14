import path from 'node:path';
import { notFound, serveFile } from '../utils/http.js';

export async function handleStatic({
  req,
  res,
  url,
  clientDir,
  sharedPublicDirs,
}) {
  // Serve known static dirs
  for (const { urlPrefix, dir } of sharedPublicDirs) {
    if (url.pathname.startsWith(urlPrefix)) {
      const relRaw = url.pathname.slice(urlPrefix.length);
      // Decode URL-escaped paths (e.g. spaces => %20) so filenames with spaces work.
      // Also prevent path traversal after decoding.
      let rel = relRaw;
      try {
        rel = decodeURIComponent(relRaw);
      } catch {
        rel = relRaw;
      }

      const base = path.resolve(dir);
      const fsPath = path.resolve(base, rel);
      if (
        fsPath !== base &&
        !fsPath.startsWith(base + path.sep)
      ) {
        return notFound(res);
      }

      return serveFile(res, fsPath);
    }
  }

  // App routes
  if (
    url.pathname === '/' ||
    url.pathname === '/index.html'
  ) {
    return serveFile(
      res,
      path.join(clientDir, 'index.html')
    );
  }
  if (url.pathname === '/login') {
    return serveFile(
      res,
      path.join(clientDir, 'index.html')
    );
  }
  if (
    url.pathname.startsWith('/app') ||
    url.pathname.startsWith('/present')
  ) {
    return serveFile(
      res,
      path.join(clientDir, 'index.html')
    );
  }

  return notFound(res);
}
