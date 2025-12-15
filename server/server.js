import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CLIENT_DIR,
  SHARED_PUBLIC_DIRS,
  repoRoot,
} from './config/paths.js';
import { loadDotEnv } from './config/env.js';
import { handleApi } from './routes/api.js';
import { handleStatic } from './routes/static.js';

function getUrl(req) {
  const host = req.headers.host || 'localhost';
  return new URL(req.url || '/', `http://${host}`);
}

async function ensureDirs() {
  await fs.mkdir(
    path.join(repoRoot, 'server', 'data', 'presentations'),
    { recursive: true }
  );
  await fs.mkdir(
    path.join(repoRoot, 'server', 'data', 'published'),
    { recursive: true }
  );
  await fs.mkdir(path.join(repoRoot, 'server', 'data', 'polls'), {
    recursive: true,
  });
  await fs.mkdir(path.join(repoRoot, 'server', 'uploads'), {
    recursive: true,
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = getUrl(req);
    if (url.pathname.startsWith('/api/'))
      return await handleApi({ repoRoot, req, res, url });
    return await handleStatic({
      repoRoot,
      req,
      res,
      url,
      clientDir: CLIENT_DIR,
      sharedPublicDirs: SHARED_PUBLIC_DIRS,
    });
  } catch (err) {
    const status = Number(err?.statusCode || 500);
    const payload = JSON.stringify(
      {
        error: status >= 500 ? 'Server error' : 'Request error',
        details: String(err?.message || err),
      },
      null,
      2
    );

    // Important for streaming endpoints (SSE): headers may already be sent.
    if (!res.headersSent && !res.writableEnded) {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(payload);
      return;
    }

    // Best-effort close without trying to write headers again.
    try {
      res.end();
    } catch {}
  }
});

await loadDotEnv(repoRoot);
await ensureDirs();

const PORT = Number(process.env.PORT || 4177);
const HOST = process.env.HOST || '127.0.0.1';
server.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error(
    `Server failed to start (${String(
      err?.code || 'ERR'
    )}): ${String(err?.message || err)}`
  );
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(
    `Slide Deck Builder running at http://${HOST}:${PORT}`
  );
});
