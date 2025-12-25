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
import {
  hasLangVersion,
  otherLang,
  projectPresentationForLang,
  resolveLangModeFromPresOrUrl,
} from '../utils/i18n.js';
import { isClientDebugLogEnabled } from '../utils/debug-log.js';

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
    const html = isClientDebugLogEnabled()
      ? raw.replace(
          '</head>',
          `  <script>window.__DEBUG_LOG__=true;</script>\n</head>`
        )
      : raw;
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    // IMPORTANT: App UI must be theme-independent. Do not inject theme vars into the app shell.
    res.end(html);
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
    try {
      const html = buildEmbedHtml(repoRoot, projected, {
        publishId,
        theme,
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

    const theme = await loadTheme(repoRoot, pres?.theme);
    const html = await buildStandaloneHtml(repoRoot, projected, {
      headHtml,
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

  // Follow code entry page
  if (url.pathname === '/go' && req.method === 'GET') {
    const host = req.headers.host || 'localhost';
    const proto = (req.headers['x-forwarded-proto'] && 
                   String(req.headers['x-forwarded-proto']).split(',')[0].trim()) || 'http';
    const baseUrl = process.env.NODE_ENV === 'production' ? 'https://slides.ciiic.nl' : `${proto}://${host}`;
    
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Enter Code - CIIIC Slides</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            padding: 0;
            font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .container {
            background: white;
            padding: 2rem;
            border-radius: 16px;
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.1);
            max-width: 400px;
            width: 90%;
            text-align: center;
        }
        .logo {
            font-size: 1.5rem;
            font-weight: 700;
            color: #333;
            margin-bottom: 0.5rem;
        }
        .subtitle {
            color: #666;
            margin-bottom: 2rem;
            font-size: 0.9rem;
        }
        h1 {
            color: #333;
            margin-bottom: 1rem;
            font-size: 1.75rem;
            font-weight: 600;
        }
        .code-input {
            font-size: 2rem;
            font-weight: 700;
            text-align: center;
            padding: 1rem;
            border: 2px solid #e1e5e9;
            border-radius: 12px;
            width: 100%;
            margin-bottom: 1rem;
            text-transform: uppercase;
            letter-spacing: 0.5rem;
            font-family: 'Courier New', monospace;
        }
        .code-input:focus {
            outline: none;
            border-color: #667eea;
            box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }
        .submit-btn {
            background: #667eea;
            color: white;
            border: none;
            padding: 1rem 2rem;
            border-radius: 8px;
            font-size: 1rem;
            font-weight: 600;
            cursor: pointer;
            width: 100%;
            margin-bottom: 1rem;
        }
        .submit-btn:hover {
            background: #5a6fd8;
        }
        .submit-btn:disabled {
            background: #ccc;
            cursor: not-allowed;
        }
        .error {
            color: #e74c3c;
            margin-top: 1rem;
            font-size: 0.9rem;
        }
        .help {
            margin-top: 1.5rem;
            padding-top: 1.5rem;
            border-top: 1px solid #e1e5e9;
            color: #666;
            font-size: 0.85rem;
            line-height: 1.4;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="logo">CIIIC Slides</div>
        <div class="subtitle">Follow Along</div>
        
        <h1>Enter Code</h1>
        
        <form id="codeForm">
            <input 
                type="text" 
                id="codeInput" 
                class="code-input" 
                placeholder="ABCD"
                maxlength="4"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
            />
            <button type="submit" class="submit-btn" id="submitBtn">
                Go to Presentation
            </button>
        </form>
        
        <div id="error" class="error" style="display: none;"></div>
        
        <div class="help">
            Enter the 4-letter code shown on the presentation screen to follow along on your device.
        </div>
    </div>

    <script>
        const form = document.getElementById('codeForm');
        const input = document.getElementById('codeInput');
        const submitBtn = document.getElementById('submitBtn');
        const errorDiv = document.getElementById('error');

        input.addEventListener('input', function() {
            // Only allow letters, convert to uppercase
            this.value = this.value.replace(/[^a-zA-Z]/g, '').toUpperCase();
            errorDiv.style.display = 'none';
        });

        input.addEventListener('keydown', function(e) {
            // Submit on Enter when 4 characters are entered
            if (e.key === 'Enter' && this.value.length === 4) {
                form.dispatchEvent(new Event('submit'));
            }
        });

        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const code = input.value.trim().toUpperCase();
            
            if (code.length !== 4) {
                showError('Please enter a 4-letter code');
                return;
            }
            
            if (!/^[A-Z]{4}$/.test(code)) {
                showError('Code must contain only letters');
                return;
            }
            
            submitBtn.disabled = true;
            submitBtn.textContent = 'Loading...';
            
            try {
                const response = await fetch(\`/api/follow-codes/\${code}\`);
                const data = await response.json();
                
                if (response.ok && data.followUrl) {
                    // Redirect to the follow URL
                    window.location.href = data.followUrl;
                } else {
                    showError(data.error || 'Code not found or expired');
                }
            } catch (error) {
                showError('Network error. Please try again.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Go to Presentation';
            }
        });

        function showError(message) {
            errorDiv.textContent = message;
            errorDiv.style.display = 'block';
        }

        // Focus input on load
        input.focus();
    </script>
</body>
</html>`;
    
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return;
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
