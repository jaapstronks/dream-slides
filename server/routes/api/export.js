import { buildStandaloneHtml } from '../../utils/export-html.js';
import { buildPrintHtml } from '../../utils/export-print.js';
import { buildSlidesPdfHtml } from '../../utils/export-pdf-slides.js';
import { buildSlidesPngExportHtml } from '../../utils/export-png-slides.js';
import { buildPptxBuffer } from '../../utils/export-pptx.js';
import { buildHandoffZipBuffer } from '../../utils/export-handoff-zip.js';
import { buildNotesDocxBuffer, buildNotesMarkdown } from '../../utils/export-notes.js';
import { renderSlideToPngBuffer } from '../../utils/render-png.js';
import { safeFilename } from '../../utils/filename.js';
import { stripLiveOnlySlidesFromPresentation } from '../../utils/public-output.js';
import {
  badRequest,
  notFound,
  unauthorized,
} from '../../utils/http.js';
import { getPresentation } from '../../storage/presentations.js';
import { presentationToDeck } from '../../../shared/slide-types.js';
import { normalizeLang, projectPresentationForLang } from '../../utils/i18n.js';
import { loadTheme } from '../../utils/themes.js';
import { canReadPresentation } from '../../utils/presentation-authz.js';

export async function handleExports({ repoRoot, req, res, url, authedUser }) {
  const exportLang = normalizeLang(url?.searchParams?.get('lang'));

  // Export
  const exportJsonMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/json$/
  );
  if (exportJsonMatch && req.method === 'GET') {
    const id = exportJsonMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const deck = presentationToDeck(projected);
    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}.json"`,
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(deck, null, 2));
    return true;
  }

  const exportHtmlMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/html$/
  );
  if (exportHtmlMatch && req.method === 'GET') {
    const id = exportHtmlMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const theme = await loadTheme(repoRoot, projected?.theme);
    const html = await buildStandaloneHtml(
      repoRoot,
      stripLiveOnlySlidesFromPresentation(projected),
      { theme }
    );
    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}.html"`,
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return true;
  }

  const exportPdfMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/pdf$/
  );
  if (exportPdfMatch && req.method === 'GET') {
    const id = exportPdfMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const theme = await loadTheme(repoRoot, projected?.theme);
    const html = await buildPrintHtml(
      repoRoot,
      stripLiveOnlySlidesFromPresentation(projected),
      { theme }
    );
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return true;
  }

  const exportPdfSlidesMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/pdf-slides$/
  );
  if (exportPdfSlidesMatch && req.method === 'GET') {
    const id = exportPdfSlidesMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const theme = await loadTheme(repoRoot, projected?.theme);
    const html = await buildSlidesPdfHtml(
      repoRoot,
      stripLiveOnlySlidesFromPresentation(projected),
      { theme }
    );
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return true;
  }

  const exportPngSlidesMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/png$/
  );
  if (exportPngSlidesMatch && req.method === 'GET') {
    const id = exportPngSlidesMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);
    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const theme = await loadTheme(repoRoot, projected?.theme);
    const html = await buildSlidesPngExportHtml(
      repoRoot,
      stripLiveOnlySlidesFromPresentation(projected),
      { theme }
    );
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
    return true;
  }

  const exportPngSlideFileMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/png\/(\d+)\.png$/
  );
  if (exportPngSlideFileMatch && req.method === 'GET') {
    const id = exportPngSlideFileMatch[1];
    const n = Number(exportPngSlideFileMatch[2] || 0) || 0; // 1-based
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const filteredPres = stripLiveOnlySlidesFromPresentation(projected);
    const theme = await loadTheme(repoRoot, projected?.theme);
    const slides = Array.isArray(filteredPres?.slides)
      ? filteredPres.slides
      : [];
    if (n < 1 || n > slides.length) return badRequest(res, 'Unknown slide');

    const scaleParam = url.searchParams.get('scale');
    const scale = Math.max(1, Math.min(3, Number(scaleParam) || 2));

    let buf;
    try {
      buf = await renderSlideToPngBuffer(repoRoot, slides[n - 1], { scale, theme });
    } catch (e) {
      return badRequest(res, String(e?.message || e));
    }

    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}-slide-${String(n).padStart(2, '0')}.png"`,
      'Cache-Control': 'no-store',
    });
    res.end(buf);
    return true;
  }

  const exportPptxMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/pptx$/
  );
  if (exportPptxMatch && req.method === 'GET') {
    const id = exportPptxMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const filteredPres = stripLiveOnlySlidesFromPresentation(projected);
    const theme = await loadTheme(repoRoot, projected?.theme);

    const scaleParam = url.searchParams.get('scale');
    const scale = Math.max(1, Math.min(3, Number(scaleParam) || 2));

    let buf;
    try {
      buf = await buildPptxBuffer(repoRoot, filteredPres, { scale, theme });
    } catch (e) {
      return badRequest(res, String(e?.message || e));
    }

    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}.pptx"`,
      'Cache-Control': 'no-store',
    });
    res.end(buf);
    return true;
  }

  const exportHandoffZipMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/handoff\.zip$/
  );
  if (exportHandoffZipMatch && req.method === 'GET') {
    const id = exportHandoffZipMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const filteredPres = stripLiveOnlySlidesFromPresentation(projected);
    const theme = await loadTheme(repoRoot, projected?.theme);

    const scaleParam = url.searchParams.get('scale');
    const scale = Math.max(1, Math.min(3, Number(scaleParam) || 2));

    let buf;
    try {
      buf = await buildHandoffZipBuffer(repoRoot, filteredPres, {
        scale,
        theme,
        lang: exportLang || '',
      });
    } catch (e) {
      return badRequest(res, String(e?.message || e));
    }

    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}-handoff.zip"`,
      'Cache-Control': 'no-store',
    });
    res.end(buf);
    return true;
  }

  const exportNotesMdMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/notes\.md$/
  );
  if (exportNotesMdMatch && req.method === 'GET') {
    const id = exportNotesMdMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const filteredPres = stripLiveOnlySlidesFromPresentation(projected);
    const md = buildNotesMarkdown(filteredPres, { includeEmpty: true });

    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}-notes.md"`,
      'Cache-Control': 'no-store',
    });
    res.end(md);
    return true;
  }

  const exportNotesDocxMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/export\/notes\.docx$/
  );
  if (exportNotesDocxMatch && req.method === 'GET') {
    const id = exportNotesDocxMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canReadPresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const projected = exportLang ? projectPresentationForLang(pres, exportLang) : pres;
    const filteredPres = stripLiveOnlySlidesFromPresentation(projected);
    const md = buildNotesMarkdown(filteredPres, { includeEmpty: true });

    let buf;
    try {
      buf = await buildNotesDocxBuffer(md);
    } catch (e) {
      return badRequest(res, String(e?.message || e));
    }

    const langSuffix =
      exportLang === 'nl' ? '-NL' : exportLang === 'en-GB' ? '-EN' : '';
    res.writeHead(200, {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${safeFilename(
        (projected.title || 'presentation') + langSuffix
      )}-notes.docx"`,
      'Cache-Control': 'no-store',
    });
    res.end(buf);
    return true;
  }

  return false;
}




