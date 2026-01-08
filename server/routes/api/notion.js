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

export async function handleNotion({ req, res, url, authedUser } = {}) {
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


