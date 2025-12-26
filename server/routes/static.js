import path from 'node:path';
import fs from 'node:fs/promises';
import { notFound, serveFile } from '../utils/http.js';
import { getPresentation } from '../storage/presentations.js';
import { getPublishedById } from '../storage/published.js';
import { buildStandaloneHtml } from '../utils/export-html.js';
import { loadTheme } from '../utils/themes.js';
import {
  buildEmbedHtml,
  parseEmbedOptionsFromUrl,
} from '../utils/embed-html.js';
import { sandboxEnabled } from '../config/sandbox.js';
import { ensureSandboxUser } from '../auth/sandbox.js';
import {
  hasLangVersion,
  otherLang,
  projectPresentationForLang,
  resolveLangModeFromPresOrUrl,
} from '../utils/i18n.js';
import { isClientDebugLogEnabled } from '../utils/debug-log.js';
import { sandboxAppSeoHeadHtml } from '../utils/sandbox-seo.js';
import { renderSandboxOgImagePng } from '../utils/sandbox-og-image.js';
import { analyticsHeadHtml } from '../utils/analytics-head.js';

export async function handleStatic({
  repoRoot,
  req,
  res,
  url,
  clientDir,
  sharedPublicDirs,
}) {
  async function serveAppIndex() {
    const htmlPath = path.join(clientDir, 'index.html');
    const raw = await fs.readFile(htmlPath, 'utf8');
    let html = raw;
    // Sandbox SEO + OG tags (root indexed, internal SPA routes noindex).
    const seo = sandboxAppSeoHeadHtml(req, { path: url?.pathname || '/' });
    if (seo) {
      html = html.replace('</head>', `  ${seo}\n</head>`);
    }
    if (isClientDebugLogEnabled()) {
      html = html.replace(
        '</head>',
        `  <script>window.__DEBUG_LOG__=true;</script>\n</head>`
      );
    }
    const analytics = analyticsHeadHtml({
      context: 'app',
      sandbox: sandboxEnabled(),
    });
    if (analytics) {
      html = html.replace('</head>', `  ${analytics}</head>`);
    }
    // Sandbox mode: assign a guest session cookie on first HTML load so the app can create isolated decks.
    if (sandboxEnabled()) {
      try {
        ensureSandboxUser(req, res);
      } catch {
        // best-effort; never fail app shell
      }
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    // IMPORTANT: App UI must be theme-independent. Do not inject theme vars into the app shell.
    res.end(html);
  }

  // Follow code entry page (static asset; kept out of this router for maintainability)
  if (
    (url.pathname === '/go' || url.pathname === '/go/') &&
    req.method === 'GET'
  ) {
    const fsPath = path.join(clientDir, 'go.html');
    return serveFile(res, fsPath);
  }

  // Published embed player (iframe-friendly, public, no auth)
  const embedMatch = url.pathname.match(
    /^\/embed\/([a-f0-9]{8})(?:-([^/]+))?$/
  );
  if (embedMatch && req.method === 'GET') {
    const publishId = embedMatch[1];
    const reqSlug = String(embedMatch[2] || '').trim();
    const entry = await getPublishedById(
      repoRoot,
      publishId
    );
    if (!entry?.presentationId) return notFound(res);

    const pres = await getPresentation(
      repoRoot,
      entry.presentationId
    );
    if (!pres) return notFound(res);

    const slug =
      String(entry.slug || '').trim() || 'presentation';
    const canonicalPath = `/embed/${publishId}-${slug}`;

    // Only redirect when a slug is provided but incorrect.
    // (If slug is omitted, keep it working for simple iframe use.)
    if (reqSlug && reqSlug !== slug) {
      const qs = url.search ? url.search : '';
      res.writeHead(302, {
        Location: `${canonicalPath}${qs}`,
        'Cache-Control': 'no-store',
      });
      res.end();
      return;
    }

    const opts = parseEmbedOptionsFromUrl(url);
    const theme = await loadTheme(repoRoot, pres?.theme);
    const modeLang = resolveLangModeFromPresOrUrl(pres, url);
    const projected = projectPresentationForLang(pres, modeLang);
    const analytics = analyticsHeadHtml({
      context: 'embed',
      sandbox: sandboxEnabled(),
    });
    try {
      const html = buildEmbedHtml(repoRoot, projected, {
        publishId,
        theme,
        lang: modeLang,
        hasOtherLang: hasLangVersion(pres, otherLang(modeLang)),
        headHtml: analytics,
        ...opts,
      });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    } catch (e) {
      // Important: keep embed iframe-friendly even if something goes wrong.
      // If we let this throw, `server/server.js` will return JSON, which is a terrible UX in Notion/iframes.
      const msgRaw = String(e?.message || e);
      const msg = escapeHtml(msgRaw);
      const stackRaw = typeof e?.stack === 'string' ? e.stack : '';
      const stack = escapeHtml(stackRaw);
      try {
        // eslint-disable-next-line no-console
        console.error(
          `[embed] render failed publishId=${publishId} slug=${slug} url=${url.pathname}${url.search}\n${stackRaw || msgRaw}`
        );
      } catch {
        // ignore
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>Embed error</title>
    <style>
      body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; background: #0b0f0e; color: rgba(255,255,255,0.92); }
      .wrap { padding: 18px; }
      .card { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 14px; padding: 14px; max-width: 900px; }
      .title { font-weight: 700; margin: 0 0 8px; }
      .help { opacity: 0.85; margin: 0; }
      code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <p class="title">Deze presentatie kan nu niet worden geladen</p>
        <p class="help">Publicatie-ID: <code>${escapeHtml(publishId)}</code></p>
        <p class="help">Foutmelding: <code>${msg}</code></p>
        ${
          stackRaw
            ? `<details style="margin-top:10px;">
            <summary style="cursor:pointer; opacity:0.9;">Technische details</summary>
            <pre style="white-space:pre-wrap; word-break:break-word; font-size:12px; opacity:0.9; margin:10px 0 0;">${stack}</pre>
          </details>`
            : ''
        }
      </div>
    </div>
  </body>
</html>`);
      return;
    }
  }

  // Published public pages (open web, no auth)
  const pubMatch = url.pathname.match(
    /^\/p\/([a-f0-9]{8})(?:-([^/]+))?$/
  );
  if (pubMatch && req.method === 'GET') {
    const publishId = pubMatch[1];
    const reqSlug = String(pubMatch[2] || '').trim();
    const entry = await getPublishedById(
      repoRoot,
      publishId
    );
    if (!entry?.presentationId) return notFound(res);

    const pres = await getPresentation(
      repoRoot,
      entry.presentationId
    );
    if (!pres) return notFound(res);

    const slug =
      String(entry.slug || '').trim() || 'presentation';
    const canonicalPath = `/p/${publishId}-${slug}`;
    if (!reqSlug || reqSlug !== slug) {
      res.writeHead(302, {
        Location: canonicalPath,
        'Cache-Control': 'no-store',
      });
      res.end();
      return;
    }

    const proto =
      (req.headers['x-forwarded-proto'] &&
        String(req.headers['x-forwarded-proto'])
          .split(',')[0]
          .trim()) ||
      'http';
    const host = req.headers.host || 'localhost';
    const origin = `${proto}://${host}`;
    const modeLang = resolveLangModeFromPresOrUrl(pres, url);
    const projected = projectPresentationForLang(pres, modeLang);
    const canonicalUrl = new URL(
      `${canonicalPath}?lang=${encodeURIComponent(modeLang)}`,
      origin
    ).href;
    const ogImageAbs = entry.ogImageUrl
      ? new URL(entry.ogImageUrl, origin).href
      : new URL(
          '/assets/images/slides-previewimage.png',
          origin
        ).href;

    const title = escapeHtml(projected.title || 'Presentation');
    const rawDesc =
      typeof pres?.description === 'string' ? pres.description.trim() : '';
    const description = escapeHtml(
      rawDesc ||
        `Bekijk de presentatie “${
          projected.title || 'Presentation'
        }”.`
    );
    const sandboxNoindex = sandboxEnabled();
    const headHtml = `
    <meta name="description" content="${description}" />
    <meta name="robots" content="${sandboxNoindex ? 'noindex,nofollow' : 'index,follow'}" />
    <link rel="canonical" href="${canonicalUrl}" />

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${sandboxNoindex ? 'Dreamslides Sandbox' : 'CIIIC Slide Creator'}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonicalUrl}" />
    <meta property="og:image" content="${ogImageAbs}" />
    <meta property="og:image:width" content="1600" />
    <meta property="og:image:height" content="900" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${ogImageAbs}" />
    `.trim();
    const analytics = analyticsHeadHtml({
      context: 'published',
      sandbox: sandboxNoindex,
    });

    const hasOther = hasLangVersion(pres, otherLang(modeLang));
    const switchHtml = hasOther
      ? (() => {
          const nlHref = `${canonicalPath}?lang=nl`;
          const enHref = `${canonicalPath}?lang=en-GB`;
          return `
            <div class="sb-segmented" style="width: 140px;" role="group" aria-label="Language">
              <a class="sb-segmented-btn ${modeLang === 'nl' ? 'is-active' : ''}" href="${escapeHtml(nlHref)}" rel="nofollow">NL</a>
              <a class="sb-segmented-btn ${modeLang === 'en-GB' ? 'is-active' : ''}" href="${escapeHtml(enHref)}" rel="nofollow">EN</a>
            </div>
          `.trim();
        })()
      : '';

    const theme = await loadTheme(repoRoot, pres?.theme);
    const html = await buildStandaloneHtml(repoRoot, projected, {
      headHtml: `${headHtml}\n${analytics}`.trim(),
      topbarRightHtml: switchHtml,
      theme,
    });
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
  }

  // Sandbox OG image (generated server-side, no binary assets committed).
  if (url.pathname === '/og/sandbox.png' && req.method === 'GET') {
    try {
      const buf = await renderSandboxOgImagePng();
      res.writeHead(200, {
        'Content-Type': 'image/png',
        // Cache for a day; safe because the image is not user-specific.
        'Cache-Control': 'public, max-age=86400',
      });
      res.end(buf);
      return;
    } catch (e) {
      // Fall back to the existing generic preview image.
      const fsPath = path.join(repoRoot, 'assets', 'images', 'slides-previewimage.png');
      return serveFile(res, fsPath);
    }
  }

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
    return serveAppIndex();
  }
  if (url.pathname === '/login') {
    return serveAppIndex();
  }
  if (
    url.pathname.startsWith('/app') ||
    url.pathname.startsWith('/settings') ||
    url.pathname.startsWith('/present') ||
    url.pathname.startsWith('/notes') ||
    url.pathname.startsWith('/notes-join') ||
    url.pathname.startsWith('/follow')
  ) {
    return serveAppIndex();
  }

  return notFound(res);
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
