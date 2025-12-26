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
import { getFeatureFlags } from './config/feature-flags.js';
import { allowRequest, getClientIp } from './utils/rate-limit.js';
import { startSandboxCleanupLoop } from './utils/sandbox-cleanup.js';
import { dataDir, uploadsDir } from './config/storage-paths.js';

function getUrl(req) {
  const host = req.headers.host || 'localhost';
  return new URL(req.url || '/', `http://${host}`);
}

async function ensureDirs() {
  const d = dataDir(repoRoot);
  await fs.mkdir(path.join(d, 'presentations'), { recursive: true });
  await fs.mkdir(path.join(d, 'published'), { recursive: true });
  await fs.mkdir(path.join(d, 'polls'), { recursive: true });
  await fs.mkdir(uploadsDir(repoRoot), { recursive: true });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = getUrl(req);

    // Demo/sandbox guardrails (best-effort): rate limit sensitive endpoints.
    const flags = getFeatureFlags();
    if (flags.demoMode || flags.sandboxMode) {
      const ip = getClientIp(req);
      const method = String(req.method || 'GET').toUpperCase();
      const p = url.pathname || '/';

      // Group by risk/cost.
      let group = null;
      if (p.startsWith('/api/presentations/') && p.includes('/export/'))
        group = 'export';
      else if (p === '/api/presentations' && method === 'POST')
        group = 'create';
      else if (p.startsWith('/api/presentations/') && method === 'PUT')
        group = 'update';
      else if (p.startsWith('/api/presentations/') && p.endsWith('/publish'))
        group = 'publish';
      else if (p.startsWith('/api/follow/') && method === 'POST')
        group = 'follow_post';

      const LIMITS = {
        export: { capacity: 8, refillPerSec: 0.25 }, // ~15/min
        publish: { capacity: 6, refillPerSec: 0.2 }, // ~12/min
        create: { capacity: 6, refillPerSec: 0.2 }, // ~12/min
        update: { capacity: 30, refillPerSec: 1 }, // ~60/min
        follow_post: { capacity: 20, refillPerSec: 1 }, // ~60/min
      };

      if (group && LIMITS[group]) {
        const ok = allowRequest(`${ip}:${group}`, LIMITS[group]);
        if (!ok) {
          res.writeHead(429, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(JSON.stringify({ error: 'Rate limit exceeded' }));
          return;
        }
      }
    }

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
startSandboxCleanupLoop(repoRoot);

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
