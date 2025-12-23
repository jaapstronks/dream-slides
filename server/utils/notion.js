function getNotionSecret() {
  return String(process.env.NOTION_SECRET || '').trim();
}

export function notionEnabled() {
  return !!getNotionSecret();
}

function notionHeaders() {
  return {
    Authorization: `Bearer ${getNotionSecret()}`,
    'Notion-Version': '2022-06-28',
    'Content-Type': 'application/json',
  };
}

async function notionFetchJson(path, { method = 'GET', body = null } = {}) {
  if (!notionEnabled()) {
    const err = new Error('Notion is not configured');
    err.statusCode = 501;
    throw err;
  }
  const res = await fetch(`https://api.notion.com/v1${path}`, {
    method,
    headers: notionHeaders(),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const ct = res.headers.get('content-type') || '';
  const payload = ct.includes('application/json')
    ? await res.json()
    : await res.text();
  if (!res.ok) {
    const msg =
      payload && typeof payload === 'object'
        ? payload?.message || payload?.error || `Notion request failed (${res.status})`
        : String(payload || '').trim() || `Notion request failed (${res.status})`;
    const err = new Error(msg);
    err.statusCode = res.status;
    err.details = payload && typeof payload === 'object' ? payload : null;
    throw err;
  }
  return payload;
}

function richTextToPlain(richText) {
  const parts = Array.isArray(richText) ? richText : [];
  return parts
    .map((rt) => String(rt?.plain_text || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('');
}

function pageTitleFromProperties(props) {
  if (!props || typeof props !== 'object') return '';
  for (const v of Object.values(props)) {
    if (!v || typeof v !== 'object') continue;
    if (v.type !== 'title') continue;
    const title = richTextToPlain(v.title);
    if (title) return title;
  }
  return '';
}

export async function searchRecentPages({ pageSize = 50 } = {}) {
  return await searchPages({
    query: '',
    pageSize,
    sort: { direction: 'descending', timestamp: 'last_edited_time' },
  });
}

export async function searchPages({
  query = '',
  pageSize = 50,
  sort = { direction: 'descending', timestamp: 'last_edited_time' },
} = {}) {
  const body = {
    query: String(query || ''),
    filter: { property: 'object', value: 'page' },
    sort:
      sort && typeof sort === 'object'
        ? sort
        : { direction: 'descending', timestamp: 'last_edited_time' },
    page_size: Math.max(1, Math.min(100, Number(pageSize) || 50)),
  };
  const out = await notionFetchJson('/search', { method: 'POST', body });
  const results = Array.isArray(out?.results) ? out.results : [];
  return results
    .filter((r) => r && typeof r === 'object' && r.object === 'page')
    .map((p) => ({
      id: String(p.id || ''),
      url: String(p.url || ''),
      lastEditedTime: String(p.last_edited_time || ''),
      createdBy: {
        id: String(p?.created_by?.id || ''),
        name: String(p?.created_by?.name || ''),
      },
      title:
        String(p?.properties?.title?.title?.[0]?.plain_text || '').trim() ||
        pageTitleFromProperties(p.properties) ||
        String(p?.id || '').slice(0, 8),
    }))
    .filter((p) => p.id);
}

async function fetchAllBlockChildren(blockId, { limit = 400 } = {}) {
  const out = [];
  let cursor = null;
  while (out.length < limit) {
    const qs = new URLSearchParams();
    qs.set('page_size', String(Math.min(100, limit - out.length)));
    if (cursor) qs.set('start_cursor', cursor);
    const resp = await notionFetchJson(
      `/blocks/${encodeURIComponent(blockId)}/children?${qs.toString()}`,
      { method: 'GET' }
    );
    const results = Array.isArray(resp?.results) ? resp.results : [];
    out.push(...results);
    if (!resp?.has_more || !resp?.next_cursor) break;
    cursor = String(resp.next_cursor || '') || null;
    if (!cursor) break;
  }
  return out;
}

function blockTextLine(block, indent = 0) {
  const pad = '  '.repeat(Math.max(0, indent));
  const type = String(block?.type || '');
  const data = block && typeof block === 'object' ? block[type] : null;

  const rt = data?.rich_text || data?.text || null;
  const txt = richTextToPlain(rt);

  if (type === 'heading_1') return txt ? `${pad}${txt}\n` : '';
  if (type === 'heading_2') return txt ? `${pad}${txt}\n` : '';
  if (type === 'heading_3') return txt ? `${pad}${txt}\n` : '';
  if (type === 'bulleted_list_item') return txt ? `${pad}- ${txt}\n` : '';
  if (type === 'numbered_list_item') return txt ? `${pad}- ${txt}\n` : '';
  if (type === 'to_do') {
    const checked = !!data?.checked;
    return txt ? `${pad}- [${checked ? 'x' : ' '}] ${txt}\n` : '';
  }
  if (type === 'quote') return txt ? `${pad}> ${txt}\n` : '';
  if (type === 'code') {
    const lang = String(data?.language || '').trim();
    const code = txt;
    if (!code) return '';
    return `${pad}${lang ? `(${lang}) ` : ''}${code}\n`;
  }
  if (type === 'callout') return txt ? `${pad}${txt}\n` : '';
  if (type === 'paragraph') return txt ? `${pad}${txt}\n` : '';
  if (type === 'toggle') return txt ? `${pad}${txt}\n` : '';

  // Fallback: try whatever rich_text we can find.
  return txt ? `${pad}${txt}\n` : '';
}

async function blocksToPlainTextPreview(blocks, {
  limit = 120,
  maxChildFetches = 4,
  childLimit = 40,
} = {}) {
  const lines = [];
  const stack = Array.isArray(blocks) ? blocks.slice(0, limit) : [];
  let childFetches = 0;

  for (const b of stack) {
    if (!b || typeof b !== 'object') continue;
    lines.push(blockTextLine(b, 0));
    if (!b.has_children) continue;
    if (childFetches >= maxChildFetches) continue;
    const id = String(b.id || '').trim();
    if (!id) continue;
    childFetches++;
    let children = [];
    try {
      children = await fetchAllBlockChildren(id, { limit: childLimit });
    } catch {
      children = [];
    }
    for (const c of children) {
      if (!c || typeof c !== 'object') continue;
      lines.push(blockTextLine(c, 1));
    }
  }

  return lines.join('').replace(/\n{3,}/g, '\n\n').trim();
}

async function blocksToPlainText(blocks, { depth = 2, limit = 400 } = {}) {
  const lines = [];
  const stack = Array.isArray(blocks) ? blocks.slice(0, limit) : [];

  async function walk(blockList, indent, remainingDepth) {
    for (const b of blockList) {
      if (!b || typeof b !== 'object') continue;
      lines.push(blockTextLine(b, indent));
      if (remainingDepth <= 0) continue;
      if (!b.has_children) continue;
      const id = String(b.id || '').trim();
      if (!id) continue;
      const children = await fetchAllBlockChildren(id, { limit: 200 });
      await walk(children, indent + 1, remainingDepth - 1);
    }
  }

  await walk(stack, 0, Math.max(0, depth));
  return lines.join('').replace(/\n{3,}/g, '\n\n').trim();
}

export async function getPlainTextFromPage(pageId, opts = {}) {
  const id = String(pageId || '').trim();
  if (!id) return '';
  const blocks = await fetchAllBlockChildren(id, { limit: 400 });
  return await blocksToPlainText(blocks, opts);
}

// Fast-ish "is there real content?" helper for subject picking.
// Intentionally shallow and block-limited to avoid too many Notion calls.
export async function getPlainTextPreviewFromPage(
  pageId,
  { limit = 120 } = {}
) {
  const id = String(pageId || '').trim();
  if (!id) return '';
  const blocks = await fetchAllBlockChildren(id, {
    limit: Math.max(1, Math.min(200, Number(limit) || 120)),
  });
  // Preview: top-level blocks + a small peek into a few child blocks.
  return await blocksToPlainTextPreview(blocks, {
    limit: blocks.length,
    maxChildFetches: 4,
    childLimit: 40,
  });
}


