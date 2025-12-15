import {
  createPresentation,
  deletePresentation,
  getPresentation,
  listPresentations,
  updatePresentation,
} from '../storage/presentations.js';
import {
  newPublishId,
  upsertPublishedEntry,
} from '../storage/published.js';
import { pickOgImageUrlFromPresentation } from '../utils/og-image.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { saveUploadFromDataUrl } from '../storage/uploads.js';
import {
  createImageLibraryItem,
  deleteImageLibraryItem,
  getImageLibraryItem,
  listImageLibrary,
  updateImageLibraryItem,
} from '../storage/image-library.js';
import {
  json,
  notFound,
  serveJson,
  badRequest,
  methodNotAllowed,
  unauthorized,
} from '../utils/http.js';
import { buildStandaloneHtml } from '../utils/export-html.js';
import { buildPrintHtml } from '../utils/export-print.js';
import { buildSlidesPdfHtml } from '../utils/export-pdf-slides.js';
import { buildSlidesPngExportHtml } from '../utils/export-png-slides.js';
import { renderSlideToPngBuffer } from '../utils/render-png.js';
import { safeFilename } from '../utils/filename.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';
import {
  deckToPresentationParts,
  presentationToDeck,
} from '../../shared/slide-types.js';
import {
  generateDeckJsonFromRawContent,
  generateSlidesToAppendFromRawContent,
} from '../utils/openai.js';
import {
  authEnabled,
  clearSessionCookie,
  devAuthBypassEnabled,
  devBypassUser,
  getUserFromRequest,
  setSessionCookie,
  verifyLogin,
} from '../auth/auth.js';
import {
  attachSessionSseClient,
  createPresentSession,
  getPresentSession,
  sendPresentSessionControlCommand,
  setPresentSessionControlEnabled,
  updatePresentSessionState,
} from '../storage/present-sessions.js';

const NAME_BY_EMAIL_FALLBACK = {
  'jaap@ciiic.nl': 'Jaap Stronks',
  'annemaryn@ciiic.nl': 'Annemaryn Koedood',
  'heleen@ciiic.nl': 'Heleen Rouw',
  'dominique@ciiic.nl': 'Dominique van Ratingen',
  'christel@ciiic.nl': 'Christel van Grinsven',
  'ferry@ciiic.nl': 'Ferry Hogenboom',
  'joram.nauta@tno.nl': 'Joram Nauta',
  'gjalt.loots@tno.nl': 'Gjalt Loots',
};

export async function handleApi({
  repoRoot,
  req,
  res,
  url,
}) {
  // Auth
  if (
    url.pathname === '/api/auth/dev-login' &&
    req.method === 'POST'
  ) {
    if (!devAuthBypassEnabled())
      return unauthorized(res, 'Dev bypass disabled');
    // If auth isn't enabled, /api/auth/me already returns an admin user, but
    // setting a session cookie makes the client path identical.
    if (authEnabled()) setSessionCookie(req, res, devBypassUser());
    return serveJson(res, 200, { user: devBypassUser() });
  }
  if (
    url.pathname === '/api/auth/login' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const email =
      typeof body?.email === 'string' ? body.email : '';
    const password =
      typeof body?.password === 'string'
        ? body.password
        : '';
    const user = verifyLogin(email, password);
    if (!user)
      return unauthorized(res, 'Invalid email/password');
    setSessionCookie(req, res, user);
    return serveJson(res, 200, {
      user: {
        email: user.email,
        role: user.role,
        name: user.name || '',
        isAdmin: user.isAdmin,
      },
    });
  }
  if (
    url.pathname === '/api/auth/logout' &&
    req.method === 'POST'
  ) {
    clearSessionCookie(req, res);
    return serveJson(res, 200, { ok: true });
  }
  if (
    url.pathname === '/api/auth/me' &&
    req.method === 'GET'
  ) {
    const u = getUserFromRequest(req);
    if (!u && authEnabled()) return unauthorized(res);
    return serveJson(res, 200, { user: u });
  }

  const authedUser = getUserFromRequest(req);
  if (authEnabled() && !authedUser)
    return unauthorized(res);

  // Presenter sessions (speaker notes companion / remote control)
  if (
    url.pathname === '/api/present-sessions' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const presentationId =
      typeof body?.presentationId === 'string'
        ? body.presentationId
        : '';
    if (!presentationId.trim())
      return badRequest(
        res,
        'Expected { presentationId: string }'
      );
    const created = await createPresentSession(repoRoot, {
      presentationId: presentationId.trim(),
    });
    if (!created)
      return badRequest(
        res,
        'Expected { presentationId: string }'
      );
    return serveJson(res, 201, created);
  }

  const sessStateMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/state$/
  );
  if (sessStateMatch) {
    const sessionId = sessStateMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    if (req.method === 'GET') {
      return serveJson(res, 200, {
        sessionId,
        presentationId: s.presentationId,
        slideId: s.state?.slideId || '',
        slideIndex: Number(s.state?.slideIndex || 0) || 0,
        updatedAt: Number(s.state?.updatedAt || 0) || 0,
        controlEnabled: !!s.controlEnabled,
      });
    }
    if (req.method === 'POST') {
      const body = await json(req);
      const presentationId =
        typeof body?.presentationId === 'string'
          ? body.presentationId
          : '';
      if (
        !presentationId.trim() ||
        presentationId.trim() !== s.presentationId
      )
        return badRequest(
          res,
          'presentationId mismatch'
        );
      const slideId =
        typeof body?.slideId === 'string' ? body.slideId : '';
      const slideIndex = Number(body?.slideIndex ?? NaN);
      if (!Number.isFinite(slideIndex))
        return badRequest(res, 'slideIndex must be a number');
      const updatedAt =
        body?.updatedAt != null
          ? Number(body.updatedAt)
          : Date.now();
      const next = await updatePresentSessionState(repoRoot, sessionId, {
        slideId,
        slideIndex,
        updatedAt,
      });
      return serveJson(res, 200, next);
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const sessEventsMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/events$/
  );
  if (sessEventsMatch && req.method === 'GET') {
    const sessionId = sessEventsMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('\n');
    await attachSessionSseClient(repoRoot, sessionId, res);
    return;
  }

  const sessEnableMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/control\/enable$/
  );
  if (sessEnableMatch && req.method === 'POST') {
    const sessionId = sessEnableMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    const next = setPresentSessionControlEnabled(
      repoRoot,
      sessionId,
      true
    );
    return serveJson(res, 200, next);
  }

  const sessDisableMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/control\/disable$/
  );
  if (sessDisableMatch && req.method === 'POST') {
    const sessionId = sessDisableMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    const next = setPresentSessionControlEnabled(
      repoRoot,
      sessionId,
      false
    );
    return serveJson(res, 200, next);
  }

  const sessControlMatch = url.pathname.match(
    /^\/api\/present-sessions\/([^/]+)\/control$/
  );
  if (sessControlMatch && req.method === 'POST') {
    const sessionId = sessControlMatch[1];
    const s = await getPresentSession(repoRoot, sessionId);
    if (!s) return notFound(res);
    const body = await json(req);
    const result = sendPresentSessionControlCommand(
      repoRoot,
      sessionId,
      body
    );
    if (!result.ok) {
      if (result.reason === 'disabled')
        return unauthorized(
          res,
          'Remote control is disabled for this session'
        );
      return badRequest(res, `Control failed: ${result.reason}`);
    }
    return serveJson(res, 200, { ok: true });
  }

  // List partner logos stored in /assets/images/partnerlogos (for editor checkbox UI)
  if (
    url.pathname === '/api/assets/partnerlogos' &&
    req.method === 'GET'
  ) {
    const dir = path.join(
      repoRoot,
      'assets',
      'images',
      'partnerlogos'
    );
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      files = [];
    }
    const allowed = new Set([
      '.svg',
      '.png',
      '.jpg',
      '.jpeg',
      '.webp',
      '.gif',
    ]);
    const urls = files
      .filter((f) =>
        allowed.has(path.extname(f).toLowerCase())
      )
      .sort((a, b) => a.localeCompare(b))
      .map((f) => `/assets/images/partnerlogos/${f}`);
    return serveJson(res, 200, { logos: urls });
  }

  // List background images stored in /assets/images/backgrounds (for title slide presets)
  if (
    url.pathname === '/api/assets/backgrounds' &&
    req.method === 'GET'
  ) {
    const dir = path.join(
      repoRoot,
      'assets',
      'images',
      'backgrounds'
    );
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      files = [];
    }
    const allowed = new Set([
      '.svg',
      '.png',
      '.jpg',
      '.jpeg',
      '.webp',
      '.gif',
      '.avif',
    ]);
    const urls = files
      .filter((f) =>
        allowed.has(path.extname(f).toLowerCase())
      )
      .sort((a, b) => a.localeCompare(b))
      .map((f) => `/assets/images/backgrounds/${f}`);
    return serveJson(res, 200, { backgrounds: urls });
  }

  // Slide type metadata (for editor UI). Keeps client/server in sync.
  if (
    url.pathname === '/api/slide-types' &&
    req.method === 'GET'
  ) {
    const meta = {};
    for (const [key, def] of Object.entries(SLIDE_TYPES)) {
      meta[key] = {
        label: def.label,
        fields: def.fields,
        defaults: def.defaults,
      };
    }
    return serveJson(res, 200, meta);
  }

  // Shared image library (shared across users)
  if (url.pathname === '/api/image-library') {
    if (req.method === 'GET') {
      const items = await listImageLibrary(repoRoot);
      return serveJson(res, 200, { items });
    }
    if (req.method === 'POST') {
      if (!authedUser?.isAdmin)
        return unauthorized(res, 'Admin required');
      const body = await json(req);
      const created = await createImageLibraryItem(repoRoot, body);
      return serveJson(res, 201, created);
    }
    return methodNotAllowed(res, ['GET', 'POST']);
  }

  const imgLibMatch = url.pathname.match(
    /^\/api\/image-library\/([^/]+)$/
  );
  if (imgLibMatch) {
    const imageId = imgLibMatch[1];
    if (req.method === 'GET') {
      const item = await getImageLibraryItem(repoRoot, imageId);
      if (!item) return notFound(res);
      return serveJson(res, 200, item);
    }
    if (req.method === 'PUT') {
      if (!authedUser?.isAdmin)
        return unauthorized(res, 'Admin required');
      const body = await json(req);
      const updated = await updateImageLibraryItem(
        repoRoot,
        imageId,
        body
      );
      if (!updated) return notFound(res);
      return serveJson(res, 200, updated);
    }
    if (req.method === 'DELETE') {
      if (!authedUser?.isAdmin)
        return unauthorized(res, 'Admin required');
      const ok = await deleteImageLibraryItem(repoRoot, imageId);
      if (!ok) return notFound(res);
      return serveJson(res, 200, { ok: true });
    }
    return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
  }

  // Presentations
  if (
    url.pathname === '/api/presentations' &&
    req.method === 'GET'
  ) {
    const list = await listPresentations(repoRoot);
    if (!authedUser?.isAdmin)
      return serveJson(
        res,
        200,
        list.filter(
          (p) =>
            p.ownerEmail &&
            p.ownerEmail === authedUser?.email
        )
      );
    return serveJson(res, 200, list);
  }

  if (
    url.pathname === '/api/presentations' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const created = await createPresentation(repoRoot, {
      ...body,
      ownerEmail: authedUser?.email || null,
    });
    return serveJson(res, 201, created);
  }

  // Import (portable JSON deck format)
  if (
    url.pathname === '/api/presentations/import/json' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const deck = body?.deck || body;
    const parts = deckToPresentationParts(deck);
    const created = await createPresentation(repoRoot, {
      title: parts.title,
      theme: parts.theme,
      ownerEmail: authedUser?.email || null,
    });
    const updated = await updatePresentation(
      repoRoot,
      created.id,
      {
        ...created,
        title: parts.title,
        theme: parts.theme,
        slides: parts.slides,
      }
    );
    return serveJson(res, 201, updated);
  }

  // AI Wizard: generate a deck from raw input and create a new presentation.
  if (
    url.pathname === '/api/ai/wizard' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const raw =
      typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim())
      return badRequest(res, 'Expected { raw: "..." }');

    const email = String(
      authedUser?.email || ''
    ).toLowerCase();
    const userName = String(
      authedUser?.name ||
        NAME_BY_EMAIL_FALLBACK[email] ||
        ''
    ).trim();
    const deck = await generateDeckJsonFromRawContent(raw, {
      userName,
    });
    const parts = deckToPresentationParts(deck);
    const created = await createPresentation(repoRoot, {
      title: parts.title,
      theme: parts.theme,
      ownerEmail: authedUser?.email || null,
    });
    const updated = await updatePresentation(
      repoRoot,
      created.id,
      {
        ...created,
        title: parts.title,
        theme: parts.theme,
        slides: parts.slides,
      }
    );
    return serveJson(res, 201, updated);
  }

  // AI Wizard: generate slides to append to an existing presentation (editor flow).
  if (
    url.pathname === '/api/ai/append-slides' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const raw =
      typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim())
      return badRequest(res, 'Expected { raw: "..." }');

    const existingDeck =
      body?.deck && typeof body.deck === 'object'
        ? body.deck
        : body?.presentation &&
          typeof body.presentation === 'object'
        ? presentationToDeck(body.presentation)
        : null;

    const slidesDeck =
      await generateSlidesToAppendFromRawContent(raw, {
        existingDeck,
      });

    // Normalize into internal slide format so validation is stable and ids exist.
    const parts = deckToPresentationParts(slidesDeck);
    const slides = Array.isArray(parts?.slides)
      ? parts.slides
      : [];

    // Extra safety: ensure required image URLs are never blank.
    for (const s of slides) {
      if (!s || typeof s !== 'object') continue;
      if (
        (s.type === 'image-slide' ||
          s.type === 'image-text-slide') &&
        (!s.content ||
          typeof s.content !== 'object' ||
          typeof s.content.image !== 'string' ||
          !s.content.image.trim())
      ) {
        s.content =
          s.content && typeof s.content === 'object'
            ? s.content
            : {};
        s.content.image =
          '/assets/images/backgrounds/backgroundpic-1.jpg';
      }
    }

    return serveJson(res, 200, { slides });
  }

  const presMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)$/
  );
  if (presMatch) {
    const id = presMatch[1];
    if (req.method === 'GET') {
      const pres = await getPresentation(repoRoot, id);
      if (!pres) return notFound(res);
      if (
        !authedUser?.isAdmin &&
        pres?.ownerEmail !== authedUser?.email
      )
        return unauthorized(res);
      return serveJson(res, 200, pres);
    }
    if (req.method === 'PUT') {
      const body = await json(req);
      const existing = await getPresentation(repoRoot, id);
      if (!existing) return notFound(res);
      if (
        !authedUser?.isAdmin &&
        existing?.ownerEmail !== authedUser?.email
      )
        return unauthorized(res);
      const updated = await updatePresentation(
        repoRoot,
        id,
        body
      );
      if (!updated) return notFound(res);
      return serveJson(res, 200, updated);
    }
    if (req.method === 'DELETE') {
      const existing = await getPresentation(repoRoot, id);
      if (!existing) return notFound(res);
      if (
        !authedUser?.isAdmin &&
        existing?.ownerEmail !== authedUser?.email
      )
        return unauthorized(res);
      const deleted = await deletePresentation(
        repoRoot,
        id
      );
      if (!deleted) return notFound(res);
      return serveJson(res, 200, { ok: true });
    }
    return methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
  }

  // Uploads
  if (
    url.pathname === '/api/uploads' &&
    req.method === 'POST'
  ) {
    const body = await json(req);
    const { dataUrl, originalName } = body || {};
    if (
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:')
    ) {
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
    return serveJson(res, 201, saved);
  }

  // Export
  const exportJsonMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/json$/
  );
  if (exportJsonMatch && req.method === 'GET') {
    const id = exportJsonMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);
    const deck = presentationToDeck(pres);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(
        pres.title || 'presentation'
      )}.json"`,
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(deck, null, 2));
    return;
  }

  const exportHtmlMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/html$/
  );
  if (exportHtmlMatch && req.method === 'GET') {
    const id = exportHtmlMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);
    const html = await buildStandaloneHtml(repoRoot, pres);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(
        pres.title || 'presentation'
      )}.html"`,
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  const exportPdfMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/pdf$/
  );
  if (exportPdfMatch && req.method === 'GET') {
    const id = exportPdfMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);
    const html = await buildPrintHtml(repoRoot, pres);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  const exportPdfSlidesMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/pdf-slides$/
  );
  if (exportPdfSlidesMatch && req.method === 'GET') {
    const id = exportPdfSlidesMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);
    const html = await buildSlidesPdfHtml(repoRoot, pres);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  const exportPngSlidesMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/png$/
  );
  if (exportPngSlidesMatch && req.method === 'GET') {
    const id = exportPngSlidesMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);
    const html = await buildSlidesPngExportHtml(repoRoot, pres);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  const exportPngSlideFileMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/png\/(\d+)\.png$/
  );
  if (exportPngSlideFileMatch && req.method === 'GET') {
    const id = exportPngSlideFileMatch[1];
    const n = Number(exportPngSlideFileMatch[2] || 0) || 0; // 1-based
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);

    const slides = Array.isArray(pres?.slides) ? pres.slides : [];
    if (n < 1 || n > slides.length)
      return badRequest(res, 'Unknown slide');

    const scaleParam = url.searchParams.get('scale');
    const scale = Math.max(
      1,
      Math.min(3, Number(scaleParam) || 2)
    );

    let buf;
    try {
      buf = await renderSlideToPngBuffer(
        repoRoot,
        slides[n - 1],
        { scale }
      );
    } catch (e) {
      return badRequest(res, String(e?.message || e));
    }

    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="${safeFilename(
        pres.title || 'presentation'
      )}-slide-${String(n).padStart(2, '0')}.png"`,
      'Cache-Control': 'no-store',
    });
    res.end(buf);
    return;
  }

  // Publish (public share link)
  const publishMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/publish$/
  );
  if (publishMatch && req.method === 'POST') {
    const id = publishMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (
      !authedUser?.isAdmin &&
      pres?.ownerEmail !== authedUser?.email
    )
      return unauthorized(res);

    // Important: generating a pixel-perfect "first slide screenshot" client-side
    // is unreliable across browsers due to canvas/SVG security restrictions.
    // Instead, pick a strong representative image from the first slide (bg image,
    // main image, first logo, etc.) so social previews are stable everywhere.
    const ogImageUrl =
      pickOgImageUrlFromPresentation(pres) ||
      '/assets/images/slides-previewimage.png';

    const publishId =
      typeof pres?.published?.id === 'string' &&
      pres.published.id
        ? pres.published.id
        : newPublishId();

    const entry = await upsertPublishedEntry(repoRoot, {
      publishId,
      presentationId: pres.id,
      title: pres.title,
      ogImageUrl,
    });

    // Persist back onto the presentation document as well (handy for exports/UI).
    const nextPres = {
      ...pres,
      published: {
        id: entry.publishId,
        slug: entry.slug,
        ogImageUrl: entry.ogImageUrl || '',
        created: entry.created,
        modified: entry.modified,
      },
    };
    await updatePresentation(repoRoot, id, nextPres);

    return serveJson(res, 200, {
      publishId: entry.publishId,
      slug: entry.slug,
      path: `/p/${entry.publishId}-${entry.slug}`,
      ogImageUrl: entry.ogImageUrl || '',
    });
  }

  return notFound(res);
}
