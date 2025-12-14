import fs from 'node:fs/promises';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

export async function json(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON body');
  }
}

export function ok(res, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
  res.end(body);
}

export function serveJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(obj, null, 2));
}

export function badRequest(res, message) {
  serveJson(res, 400, { error: message || 'Bad request' });
}

export function unauthorized(res, message = 'Unauthorized') {
  serveJson(res, 401, { error: 'Unauthorized', details: message });
}

export function notFound(res) {
  serveJson(res, 404, { error: 'Not found' });
}

export function methodNotAllowed(res, allowed) {
  res.writeHead(405, {
    'Content-Type': 'application/json; charset=utf-8',
    Allow: allowed.join(', '),
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify({ error: 'Method not allowed' }));
}

export async function serveFile(res, absolutePath) {
  try {
    const stat = await fs.stat(absolutePath);
    if (!stat.isFile()) return notFound(res);
    const ext = path.extname(absolutePath).toLowerCase();
    const ct = MIME[ext] || 'application/octet-stream';
    const buf = await fs.readFile(absolutePath);
    res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'no-store' });
    res.end(buf);
  } catch {
    notFound(res);
  }
}


