import { badRequest, json, serveJson } from '../../utils/http.js';
import { getFeatureFlags } from '../../config/feature-flags.js';
import {
  extractPageId,
  fetchNotionPage,
  getPlainTextFromPage,
  getPlainTextPreviewFromPage,
  notionEnabled,
  publishEmbedToNotionPage,
  searchPages,
  searchRecentPages,
} from '../../utils/notion.js';
import { convertNotionPage } from '../../utils/convert-notion.js';
import {
  createPresentation,
  updatePresentation,
} from '../../storage/presentations.js';
import { deckToPresentationParts } from '../../../shared/slide-types.js';

function normName(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const STOP_WORDS = new Set([
  // NL + EN (very small; just for keyword extraction heuristics)
  'de',
  'het',
  'een',
  'en',
  'of',
  'voor',
  'van',
  'met',
  'op',
  'aan',
  'in',
  'bij',
  'naar',
  'over',
  'door',
  'the',
  'a',
  'an',
  'and',
  'or',
  'to',
  'of',
  'in',
  'for',
  'with',
  'on',
  'at',
  'by',
  'from',
  'about',
]);

function extractKeywordsFromTitle(title) {
  const t = String(title || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\u00C0-\u024F]+/gi, ' ')
    .trim();
  const parts = t.split(/\s+/g).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (p.length < 4) continue;
    if (STOP_WORDS.has(p)) continue;
    if (out.includes(p)) continue;
    out.push(p);
  }
  return out;
}

function pickKeywordForPage(p) {
  const title = String(p?.title || '').trim();
  const kws = extractKeywordsFromTitle(title);
  return kws[0] || '';
}

function looksLikeUsableDoc(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  // Must have at least 2 "paragraph-ish" chunks and some minimum length.
  const paras = t.split(/\n\s*\n/g).map((p) => p.trim()).filter(Boolean);
  const charCount = t.replace(/\s+/g, ' ').trim().length;
  // Either:
  // - multiple paragraphs with a moderate amount of text, or
  // - one big chunk of text.
  if (charCount >= 700) return true;
  if (charCount < 300) return false;
  if (paras.length < 2) return false;
  return true;
}

export async function handleNotion({ req, res, url, authedUser, repoRoot } = {}) {
  const flags = getFeatureFlags();
  const featureOn = !!flags?.enableNotion;

  // Lightweight UI capability detection.
  // The "fetch" capability just requires NOTION_SECRET to be set.
  // The full "subjects/compose" features require NOTION_FEATURE=1 as well.
  if (url.pathname === '/api/notion/status' && req.method === 'GET') {
    serveJson(res, 200, {
      enabled: notionEnabled(),
      fullFeatures: featureOn && notionEnabled(),
    });
    return true;
  }

  // Fetch a single Notion page by URL or ID.
  // This endpoint is available even if the feature flag is off, as long as Notion is configured.
  if (url.pathname === '/api/notion/fetch' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }

    const body = await json(req);
    const urlOrId = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!urlOrId) {
      return badRequest(res, 'Expected { url } with a Notion page URL or ID');
    }

    const pageId = extractPageId(urlOrId);
    if (!pageId) {
      return badRequest(res, 'Invalid Notion URL or page ID format');
    }

    try {
      const result = await fetchNotionPage(urlOrId);
      serveJson(res, 200, {
        title: result.title,
        content: result.content,
        pageId: result.pageId,
      });
    } catch (e) {
      const msg = String(e?.message || e || 'Unknown error');
      const code = e?.statusCode || 500;
      // Helpful error messages for common Notion API errors
      if (msg.includes('Could not find') || code === 404) {
        return badRequest(res, 'Page not found. Make sure the page is shared with your Notion integration.');
      }
      if (msg.includes('unauthorized') || code === 401 || code === 403) {
        return badRequest(res, 'Access denied. Make sure the page is shared with your Notion integration.');
      }
      serveJson(res, code >= 400 && code < 600 ? code : 500, { error: msg });
    }
    return true;
  }

  // Publish to Notion: append embed blocks to the source page.
  // Expects { pageId, embedUrl, title?, lang? }
  if (url.pathname === '/api/notion/publish' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }

    const body = await json(req);
    const pageId = typeof body?.pageId === 'string' ? body.pageId.trim() : '';
    const embedUrl = typeof body?.embedUrl === 'string' ? body.embedUrl.trim() : '';
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const lang = body?.lang === 'en-GB' ? 'en-GB' : 'nl';

    if (!pageId) {
      return badRequest(res, 'Expected { pageId } - the Notion page ID to publish to');
    }
    if (!embedUrl) {
      return badRequest(res, 'Expected { embedUrl } - the presentation embed URL');
    }

    const normalizedPageId = extractPageId(pageId);
    if (!normalizedPageId) {
      return badRequest(res, 'Invalid Notion page ID format');
    }

    try {
      const result = await publishEmbedToNotionPage(normalizedPageId, {
        embedUrl,
        title,
        lang,
      });
      serveJson(res, 200, {
        success: true,
        message: lang === 'nl'
          ? 'Presentatie toegevoegd aan Notion-pagina'
          : 'Presentation added to Notion page',
        blocksAdded: result.blocksAdded,
      });
    } catch (e) {
      const msg = String(e?.message || e || 'Unknown error');
      const code = e?.statusCode || 500;
      if (msg.includes('Could not find') || code === 404) {
        return badRequest(res, 'Notion page not found. Make sure the page is shared with your Notion integration.');
      }
      if (msg.includes('unauthorized') || code === 401 || code === 403) {
        return badRequest(res, 'Access denied. Make sure the page is shared with your Notion integration and has edit permissions.');
      }
      serveJson(res, code >= 400 && code < 600 ? code : 500, { error: msg });
    }
    return true;
  }

  // Import from Notion: convert a Notion page to a full presentation.
  // Uses the same AI pipeline as file conversion.
  if (url.pathname === '/api/notion/import' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }

    const body = await json(req);
    const urlOrId = typeof body?.url === 'string' ? body.url.trim() : '';
    const lang = body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : 'auto';
    const theme = typeof body?.theme === 'string' && body.theme.trim() ? body.theme.trim() : 'default';
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;

    if (!urlOrId) {
      return badRequest(res, 'Expected { url } with a Notion page URL or ID');
    }

    const pageId = extractPageId(urlOrId);
    if (!pageId) {
      return badRequest(res, 'Invalid Notion URL or page ID format');
    }

    try {
      // Convert the Notion page
      const { deck, report, pageId: normalizedPageId } = await convertNotionPage(urlOrId, {
        lang,
        vendor,
        enableLogging: true,
      });

      if (!deck || report.errors.length > 0) {
        serveJson(res, 422, {
          success: false,
          report,
          error: report.errors.join('; ') || 'Conversion failed',
        });
        return true;
      }

      // Create the presentation from the deck
      const parts = deckToPresentationParts(deck);
      const effectiveLang = deck.lang || deck._generationMeta?.effectiveLang || 'nl';

      const created = await createPresentation(repoRoot, {
        title: parts.title || deck.title || 'Imported from Notion',
        theme,
        ownerEmail: authedUser?.email || null,
        lang: effectiveLang,
        notionSourcePageId: normalizedPageId, // Store for "Publish to Notion" feature
        settings: {
          stepParagraphs: true,
          transitions: { preset: 'fade' },
        },
      });

      const updated = await updatePresentation(
        repoRoot,
        created.id,
        {
          ...created,
          title: parts.title || deck.title || 'Imported from Notion',
          slides: parts.slides,
        },
        { actorEmail: authedUser?.email || null }
      );

      serveJson(res, 201, {
        success: true,
        presentation: updated,
        report,
        detectedLang: effectiveLang,
      });
    } catch (e) {
      const msg = String(e?.message || e || 'Unknown error');
      const code = e?.statusCode || 500;
      if (msg.includes('Could not find') || code === 404) {
        return badRequest(res, 'Notion page not found. Make sure the page is shared with your Notion integration.');
      }
      if (msg.includes('unauthorized') || code === 401 || code === 403) {
        return badRequest(res, 'Access denied. Make sure the page is shared with your Notion integration.');
      }
      serveJson(res, code >= 400 && code < 600 ? code : 500, { error: msg });
    }
    return true;
  }

  // Streaming import from Notion: provides real-time status updates.
  if (url.pathname === '/api/notion/import/stream' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }

    const body = await json(req);
    const urlOrId = typeof body?.url === 'string' ? body.url.trim() : '';
    const lang = body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : 'auto';
    const theme = typeof body?.theme === 'string' && body.theme.trim() ? body.theme.trim() : 'default';
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;

    if (!urlOrId) {
      return badRequest(res, 'Expected { url } with a Notion page URL or ID');
    }

    const pageId = extractPageId(urlOrId);
    if (!pageId) {
      return badRequest(res, 'Invalid Notion URL or page ID format');
    }

    // Set up SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const sendEvent = (event, data) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Initial messages (Dutch by default - actual content language is auto-detected)
    const isNl = true;
    const initialMessages = isNl
      ? ['Notion-pagina ophalen...', 'Inhoud analyseren...', 'Afbeeldingen verwerken...']
      : ['Fetching Notion page...', 'Analyzing content...', 'Processing images...'];

    try {
      let progress = 5;
      const progressStep = Math.floor(20 / initialMessages.length);

      for (const msg of initialMessages) {
        sendEvent('status', { message: msg, phase: 'fetch', progress });
        progress += progressStep;
        await new Promise((r) => setTimeout(r, 1200));
      }

      sendEvent('status', {
        message: isNl ? 'Inhoud converteren naar slides...' : 'Converting content to slides...',
        phase: 'convert',
        progress: 28,
      });

      const statusMessages = [];
      let statusMessagesSent = false;

      // Convert with streaming callbacks
      const { deck, report, pageId: normalizedPageId } = await convertNotionPage(urlOrId, {
        lang,
        vendor,
        enableLogging: true,
        onStatusMessage: (msg) => {
          statusMessages.push(msg);
          if (!statusMessagesSent) {
            sendEvent('status', {
              message: msg,
              phase: 'convert',
              progress: Math.min(25 + statusMessages.length * 3, 75),
            });
          }
        },
        onOutlineComplete: (outline) => {
          if (outline?.statusMessages?.length > 0) {
            statusMessagesSent = true;
            sendEvent('messages', { statusMessages: outline.statusMessages });
          }
        },
      });

      if (statusMessages.length > 0 && !statusMessagesSent) {
        sendEvent('messages', { statusMessages });
      }

      if (!deck || report.errors.length > 0) {
        sendEvent('error', {
          error: report.errors.join('; ') || 'Conversion failed',
          report,
        });
        res.end();
        return true;
      }

      // Post-conversion messages
      const slideCount = deck?.slides?.length || 0;
      sendEvent('status', {
        message: isNl
          ? `${slideCount} slide${slideCount !== 1 ? 's' : ''} gegenereerd`
          : `Generated ${slideCount} slide${slideCount !== 1 ? 's' : ''}`,
        progress: 85,
        phase: 'finalize',
      });
      await new Promise((r) => setTimeout(r, 300));

      sendEvent('status', {
        message: isNl ? 'Presentatie opbouwen...' : 'Building presentation...',
        progress: 90,
        phase: 'finalize',
      });
      await new Promise((r) => setTimeout(r, 200));

      sendEvent('status', {
        message: isNl ? 'Opslaan in bibliotheek...' : 'Saving to library...',
        progress: 95,
        phase: 'save',
      });

      // Create the presentation
      const parts = deckToPresentationParts(deck);
      const effectiveLang = deck.lang || deck._generationMeta?.effectiveLang || 'nl';

      const created = await createPresentation(repoRoot, {
        title: parts.title || deck.title || 'Imported from Notion',
        theme,
        ownerEmail: authedUser?.email || null,
        lang: effectiveLang,
        notionSourcePageId: normalizedPageId,
        settings: {
          stepParagraphs: true,
          transitions: { preset: 'fade' },
        },
      });

      const updated = await updatePresentation(
        repoRoot,
        created.id,
        {
          ...created,
          title: parts.title || deck.title || 'Imported from Notion',
          slides: parts.slides,
        },
        { actorEmail: authedUser?.email || null }
      );

      sendEvent('complete', {
        presentation: updated,
        report,
        detectedLang: effectiveLang,
      });
    } catch (e) {
      console.error('[Notion Import Stream] Error:', e);
      const msg = String(e?.message || e || 'Unknown error');
      sendEvent('error', { error: msg });
    }

    res.end();
    return true;
  }

  // Feature gated: keep code shipped, but disabled unless explicitly enabled.
  if (!featureOn) return false;

  // Subject picker for AI wizard: return 3 recent "subjects" for this creator.
  if (url.pathname === '/api/notion/subjects' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }

    const body = await json(req);
    const keyword =
      typeof body?.keyword === 'string' ? body.keyword.trim() : '';
    const hasKeyword = keyword.length >= 2;

    const all = hasKeyword
      ? await searchPages({ query: keyword, pageSize: 50 })
      : await searchRecentPages({ pageSize: 50 });
    const candidates = all; // already sorted; scan until we find 3 usable docs

    const subjects = [];
    let checked = 0;
    const MAX_LOOKUPS = 20; // safety: keep Notion calls bounded
    for (const p of candidates) {
      if (!p?.id) continue;
      if (checked >= MAX_LOOKUPS) break;
      checked++;
      let preview = '';
      try {
        preview = await getPlainTextPreviewFromPage(p.id, { limit: 120 });
      } catch {
        preview = '';
      }
      if (!looksLikeUsableDoc(preview)) continue;
      const keyword = pickKeywordForPage(p);
      subjects.push({
        pageId: p.id,
        title: String(p.title || '').trim() || 'Untitled',
        keyword: keyword || null,
      });
      if (subjects.length >= 3) break;
    }

    if (!subjects.length) {
      badRequest(
        res,
        'No recent Notion pages found.'
      );
      return true;
    }

    serveJson(res, 200, {
      subjects,
      meta: {
        checkedPages: checked,
        mode: hasKeyword ? 'search' : 'recent',
        keyword: hasKeyword ? keyword : null,
        total: all.length,
      },
    });
    return true;
  }

  // Compose raw input for the existing AI wizard (no attribution).
  if (url.pathname === '/api/notion/compose' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }

    const body = await json(req);
    const pageId = typeof body?.pageId === 'string' ? body.pageId.trim() : '';
    const keywordRaw =
      typeof body?.keyword === 'string' ? body.keyword.trim() : '';
    const keyword = keywordRaw ? keywordRaw.toLowerCase() : '';
    const hasKeyword = keyword.length >= 2;

    // If we don't have a page id but we do have a keyword: compose from multiple pages matching that keyword.
    if (!pageId) {
      if (!hasKeyword) return badRequest(res, 'Expected { pageId } or { keyword }');

      const results = await searchPages({ query: keywordRaw, pageSize: 50 });
      const ids = [];
      let checked = 0;
      const MAX_LOOKUPS = 12;
      for (const p of results) {
        if (!p?.id) continue;
        if (checked >= MAX_LOOKUPS) break;
        checked++;
        let preview = '';
        try {
          preview = await getPlainTextPreviewFromPage(p.id, { limit: 120 });
        } catch {
          preview = '';
        }
        if (!looksLikeUsableDoc(preview)) continue;
        ids.push(p.id);
        if (ids.length >= 3) break;
      }
      if (!ids.length)
        return badRequest(res, 'No readable Notion content found for this keyword.');

      const chunks = [];
      for (const id of ids) {
        const text = await getPlainTextFromPage(id, { depth: 2, limit: 400 });
        if (text) chunks.push(text);
      }
      const raw = chunks.join('\n\n').trim();
      if (!raw) return badRequest(res, 'No readable Notion content found.');
      serveJson(res, 200, {
        raw,
        meta: { pagesUsed: ids.length, checkedPages: checked, mode: 'search' },
      });
      return true;
    }

    const base = hasKeyword
      ? await searchPages({ query: keywordRaw, pageSize: 50 })
      : await searchRecentPages({ pageSize: 50 });

    // Pick related pages based on keyword matching in the title (best-effort).
    const related =
      keyword.length >= 4
        ? base.filter((p) =>
            String(p?.title || '').toLowerCase().includes(keyword)
          )
        : [];

    // Always include chosen page first; then add up to 2 related distinct pages that look usable.
    const ids = [pageId];
    let relatedChecked = 0;
    const MAX_RELATED_LOOKUPS = 6;
    for (const p of related) {
      if (!p?.id) continue;
      if (p.id === pageId) continue;
      if (relatedChecked >= MAX_RELATED_LOOKUPS) break;
      relatedChecked++;
      let preview = '';
      try {
        preview = await getPlainTextPreviewFromPage(p.id, { limit: 120 });
      } catch {
        preview = '';
      }
      if (!looksLikeUsableDoc(preview)) continue;
      ids.push(p.id);
      if (ids.length >= 3) break;
    }

    const chunks = [];
    for (const id of ids) {
      const text = await getPlainTextFromPage(id, { depth: 2, limit: 400 });
      if (text) chunks.push(text);
    }
    const raw = chunks.join('\n\n').trim();
    if (!raw) return badRequest(res, 'No readable Notion content found.');

    serveJson(res, 200, {
      raw,
      meta: {
        pagesUsed: ids.length,
        mode: hasKeyword ? 'search+related' : 'recent+related',
        relatedCheckedPages: relatedChecked,
      },
    });
    return true;
  }

  // Backwards-compatible: old endpoint returns the first subject’s composed raw.
  if (url.pathname === '/api/notion/suggest' && req.method === 'POST') {
    if (!notionEnabled()) {
      serveJson(res, 501, {
        error: 'Notion not configured',
        details: 'Set NOTION_SECRET on the server to enable this feature.',
      });
      return true;
    }
    const all = await searchRecentPages({ pageSize: 50 });
    const filtered = all;
    const picked = filtered[0] || null;
    if (!picked) return badRequest(res, 'No recent Notion pages found.');
    const raw = (
      await getPlainTextFromPage(picked.id, { depth: 2, limit: 400 })
    ).trim();
    if (!raw) return badRequest(res, 'No readable Notion content found.');
    serveJson(res, 200, { raw });
    return true;
  }

  return false;
}


