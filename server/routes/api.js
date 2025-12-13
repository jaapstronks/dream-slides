import {
  createPresentation,
  deletePresentation,
  getPresentation,
  listPresentations,
  updatePresentation,
} from '../storage/presentations.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { saveUploadFromDataUrl } from '../storage/uploads.js';
import { json, notFound, serveJson, badRequest, methodNotAllowed } from '../utils/http.js';
import { buildStandaloneHtml } from '../utils/export-html.js';
import { buildPrintHtml } from '../utils/export-print.js';
import { safeFilename } from '../utils/filename.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import { deckToPresentationParts, presentationToDeck } from '../../shared/slide-types.js';
import { generateDeckJsonFromRawContent } from '../utils/openai.js';

export async function handleApi({ repoRoot, req, res, url }) {
  // List partner logos stored in /assets/images/partnerlogos (for editor checkbox UI)
  if (url.pathname === '/api/assets/partnerlogos' && req.method === 'GET') {
    const dir = path.join(repoRoot, 'assets', 'images', 'partnerlogos');
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      files = [];
    }
    const allowed = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif']);
    const urls = files
      .filter((f) => allowed.has(path.extname(f).toLowerCase()))
      .sort((a, b) => a.localeCompare(b))
      .map((f) => `/assets/images/partnerlogos/${f}`);
    return serveJson(res, 200, { logos: urls });
  }

  // Slide type metadata (for editor UI). Keeps client/server in sync.
  if (url.pathname === '/api/slide-types' && req.method === 'GET') {
    const meta = {};
    for (const [key, def] of Object.entries(SLIDE_TYPES)) {
      meta[key] = { label: def.label, fields: def.fields, defaults: def.defaults };
    }
    return serveJson(res, 200, meta);
  }

  // Presentations
  if (url.pathname === '/api/presentations' && req.method === 'GET') {
    const list = await listPresentations(repoRoot);
    return serveJson(res, 200, list);
  }

  if (url.pathname === '/api/presentations' && req.method === 'POST') {
    const body = await json(req);
    const created = await createPresentation(repoRoot, body);
    return serveJson(res, 201, created);
  }

  // Import (portable JSON deck format)
  if (url.pathname === '/api/presentations/import/json' && req.method === 'POST') {
    const body = await json(req);
    const deck = body?.deck || body;
    const parts = deckToPresentationParts(deck);
    const created = await createPresentation(repoRoot, { title: parts.title, theme: parts.theme });
    const updated = await updatePresentation(repoRoot, created.id, {
      ...created,
      title: parts.title,
      theme: parts.theme,
      slides: parts.slides,
    });
    return serveJson(res, 201, updated);
  }

  // AI Wizard: generate a deck from raw input and create a new presentation.
  if (url.pathname === '/api/ai/wizard' && req.method === 'POST') {
    const body = await json(req);
    const raw = typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim()) return badRequest(res, 'Expected { raw: "..." }');

    const deck = await generateDeckJsonFromRawContent(raw);
    const parts = deckToPresentationParts(deck);
    const created = await createPresentation(repoRoot, { title: parts.title, theme: parts.theme });
    const updated = await updatePresentation(repoRoot, created.id, {
      ...created,
      title: parts.title,
      theme: parts.theme,
      slides: parts.slides,
    });
    return serveJson(res, 201, updated);
  }

  const presMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)$/);
  if (presMatch) {
    const id = presMatch[1];
    if (req.method === 'GET') {
      const pres = await getPresentation(repoRoot, id);
      if (!pres) return notFound(res);
      return serveJson(res, 200, pres);
    }
    if (req.method === 'PUT') {
      const body = await json(req);
      const updated = await updatePresentation(repoRoot, id, body);
      if (!updated) return notFound(res);
      return serveJson(res, 200, updated);
    }
    if (req.method === 'DELETE') {
      const deleted = await deletePresentation(repoRoot, id);
      if (!deleted) return notFound(res);
      return serveJson(res, 200, { ok: true });
    }
    return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
  }

  // Uploads
  if (url.pathname === '/api/uploads' && req.method === 'POST') {
    const body = await json(req);
    const { dataUrl, originalName } = body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      return badRequest(res, 'Expected { dataUrl: "data:<mime>;base64,..." }');
    }
    const saved = await saveUploadFromDataUrl(repoRoot, dataUrl, originalName);
    return serveJson(res, 201, saved);
  }

  // Export
  const exportJsonMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)\/export\/json$/);
  if (exportJsonMatch && req.method === 'GET') {
    const id = exportJsonMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    const deck = presentationToDeck(pres);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(pres.title || 'presentation')}.json"`,
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(deck, null, 2));
    return;
  }

  const exportHtmlMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)\/export\/html$/);
  if (exportHtmlMatch && req.method === 'GET') {
    const id = exportHtmlMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    const html = await buildStandaloneHtml(repoRoot, pres);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(pres.title || 'presentation')}.html"`,
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  const exportPdfMatch = url.pathname.match(/^\/api\/presentations\/([^/]+)\/export\/pdf$/);
  if (exportPdfMatch && req.method === 'GET') {
    const id = exportPdfMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    const html = await buildPrintHtml(repoRoot, pres);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  return notFound(res);
}


