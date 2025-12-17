import path from 'node:path';
import { notFound, serveFile } from '../utils/http.js';
import { getPresentation } from '../storage/presentations.js';
import { getPublishedById } from '../storage/published.js';
import { buildStandaloneHtml } from '../utils/export-html.js';
import {
  buildEmbedHtml,
  parseEmbedOptionsFromUrl,
} from '../utils/embed-html.js';
import {
  hasLangVersion,
  otherLang,
  projectPresentationForLang,
  resolveLangModeFromPresOrUrl,
} from '../utils/i18n.js';

export async function handleStatic({
  repoRoot,
  req,
  res,
  url,
  clientDir,
  sharedPublicDirs,
}) {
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
    const modeLang = resolveLangModeFromPresOrUrl(pres, url);
    const projected = projectPresentationForLang(pres, modeLang);
    const html = buildEmbedHtml(repoRoot, projected, {
      publishId,
      lang: modeLang,
      hasOtherLang: hasLangVersion(pres, otherLang(modeLang)),
      ...opts,
    });
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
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
    const description = escapeHtml(
      `Bekijk de presentatie “${
        projected.title || 'Presentation'
      }”.`
    );
    const headHtml = `
    <meta name="description" content="${description}" />
    <meta name="robots" content="index,follow" />
    <link rel="canonical" href="${canonicalUrl}" />

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="CIIIC Slide Creator" />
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

    const html = await buildStandaloneHtml(repoRoot, projected, {
      headHtml,
      topbarRightHtml: switchHtml,
    });
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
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
    url.pathname.startsWith('/present') ||
    url.pathname.startsWith('/notes') ||
    url.pathname.startsWith('/notes-join') ||
    url.pathname.startsWith('/poll') ||
    url.pathname.startsWith('/follow')
  ) {
    return serveFile(
      res,
      path.join(clientDir, 'index.html')
    );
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
