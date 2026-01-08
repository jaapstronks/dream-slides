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

/**
 * Extract image URL from an image block.
 * Notion images can be external URLs or hosted on Notion's CDN.
 */
function extractImageFromBlock(block) {
  if (block?.type !== 'image') return null;
  const imageData = block.image;
  if (!imageData) return null;

  let url = null;
  if (imageData.type === 'external') {
    url = imageData.external?.url;
  } else if (imageData.type === 'file') {
    url = imageData.file?.url;
  }

  if (!url) return null;

  const caption = richTextToPlain(imageData.caption);
  return { url, caption, blockId: block.id };
}

/**
 * Extract table data from a table block.
 * Returns { headers: string[], rows: string[][] }
 */
async function extractTableFromBlock(block) {
  if (block?.type !== 'table') return null;

  const tableData = block.table;
  if (!tableData) return null;

  const hasColumnHeader = tableData.has_column_header;
  const hasRowHeader = tableData.has_row_header;

  // Fetch table rows (they are child blocks)
  let rows = [];
  try {
    const children = await fetchAllBlockChildren(block.id, { limit: 200 });
    for (const child of children) {
      if (child?.type !== 'table_row') continue;
      const cells = child.table_row?.cells || [];
      const rowData = cells.map((cell) => richTextToPlain(cell));
      rows.push(rowData);
    }
  } catch (e) {
    console.error('Failed to fetch table rows:', e);
    return null;
  }

  if (rows.length === 0) return null;

  // If has column header, first row is headers
  const headers = hasColumnHeader ? rows[0] : [];
  const dataRows = hasColumnHeader ? rows.slice(1) : rows;

  return {
    headers,
    rows: dataRows,
    hasColumnHeader,
    hasRowHeader,
    blockId: block.id,
  };
}

/**
 * Extract rich content from a Notion page.
 * Returns structured data similar to PPTX parser output:
 * {
 *   title: string,
 *   pageId: string,
 *   sections: [{
 *     heading: string | null,
 *     textContent: string,
 *     images: [{ url, caption }],
 *     tables: [{ headers, rows }],
 *   }],
 *   metadata: { author?, lastEdited? }
 * }
 */
export async function extractRichContentFromPage(pageId, { depth = 3, limit = 600 } = {}) {
  const id = String(pageId || '').trim();
  if (!id) {
    const err = new Error('Page ID is required');
    err.statusCode = 400;
    throw err;
  }

  // Fetch page metadata
  const page = await notionFetchJson(`/pages/${id}`, { method: 'GET' });
  const title = pageTitleFromProperties(page?.properties) || 'Untitled';
  const lastEdited = page?.last_edited_time || null;

  // Fetch all blocks
  const blocks = await fetchAllBlockChildren(id, { limit });

  const sections = [];
  let currentSection = {
    heading: null,
    textContent: '',
    images: [],
    tables: [],
  };

  async function processBlock(block, indent = 0) {
    const type = String(block?.type || '');

    // New section on major heading
    if (type === 'heading_1' || type === 'heading_2') {
      // Save current section if it has content
      if (currentSection.textContent.trim() || currentSection.images.length || currentSection.tables.length) {
        sections.push(currentSection);
      }
      const headingText = richTextToPlain(block[type]?.rich_text);
      currentSection = {
        heading: headingText || null,
        textContent: '',
        images: [],
        tables: [],
      };
      return;
    }

    // Extract image
    if (type === 'image') {
      const img = extractImageFromBlock(block);
      if (img) {
        currentSection.images.push(img);
        if (img.caption) {
          currentSection.textContent += `[Image: ${img.caption}]\n`;
        }
      }
      return;
    }

    // Extract table
    if (type === 'table') {
      const table = await extractTableFromBlock(block);
      if (table) {
        currentSection.tables.push(table);
        // Add table as text representation too
        let tableText = '\n[Table]\n';
        if (table.headers.length) {
          tableText += `| ${table.headers.join(' | ')} |\n`;
        }
        for (const row of table.rows) {
          tableText += `| ${row.join(' | ')} |\n`;
        }
        currentSection.textContent += tableText;
      }
      return;
    }

    // Regular text block
    const line = blockTextLine(block, indent);
    if (line) {
      currentSection.textContent += line;
    }

    // Process children
    if (block.has_children && depth > 0) {
      try {
        const children = await fetchAllBlockChildren(block.id, { limit: 100 });
        for (const child of children) {
          await processBlock(child, indent + 1);
        }
      } catch {
        // Ignore child fetch errors
      }
    }
  }

  // Process all blocks
  for (const block of blocks) {
    await processBlock(block, 0);
  }

  // Don't forget the last section
  if (currentSection.textContent.trim() || currentSection.images.length || currentSection.tables.length) {
    sections.push(currentSection);
  }

  // Collect all images for easy access
  const allImages = sections.flatMap((s) => s.images);

  return {
    title,
    pageId: id,
    sections,
    allImages,
    metadata: {
      lastEdited,
    },
  };
}

/**
 * Format rich Notion content for AI processing (similar to formatSlidesForAi).
 * Creates a text representation suitable for the two-phase AI pipeline.
 */
export function formatNotionContentForAi(richContent) {
  const lines = [];

  lines.push(`NOTION PAGE: ${richContent.title}`);
  lines.push('');
  lines.push('=== CONTENT ===');
  lines.push('');

  for (const section of richContent.sections) {
    if (section.heading) {
      lines.push(`## ${section.heading}`);
      lines.push('');
    }

    if (section.textContent.trim()) {
      lines.push(section.textContent.trim());
      lines.push('');
    }

    // Note images for AI context
    if (section.images.length > 0) {
      for (const img of section.images) {
        if (img.caption) {
          lines.push(`[IMAGE: ${img.caption}]`);
        } else {
          lines.push('[IMAGE]');
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n').trim();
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

/**
 * Extract a Notion page ID from a URL or raw ID.
 * Handles:
 * - Clean 32-char hex IDs
 * - Full Notion URLs: https://www.notion.so/workspace/Page-Title-abc123...
 * - Short URLs: https://notion.so/abc123...
 * - IDs with dashes
 */
export function extractPageId(urlOrId) {
  const input = String(urlOrId || '').trim();
  if (!input) return null;

  // Already a clean 32-char hex ID?
  if (/^[a-f0-9]{32}$/i.test(input)) return input.toLowerCase();

  // UUID with dashes (36 chars)?
  if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input)) {
    return input.replace(/-/g, '').toLowerCase();
  }

  // URL? Extract the ID from the path
  let url;
  try {
    url = new URL(input);
  } catch {
    // Maybe it's a partial URL without protocol
    try {
      url = new URL(`https://${input}`);
    } catch {
      return null;
    }
  }

  // Must be a notion.so domain
  if (!url.hostname.endsWith('notion.so') && !url.hostname.endsWith('notion.site')) {
    return null;
  }

  // The page ID is typically the last 32 hex chars in the path
  // e.g., /workspace/Page-Title-abc123def456... or just /abc123def456...
  const path = url.pathname;
  // Look for 32 hex chars at the end of a segment
  const match = path.match(/([a-f0-9]{32})(?:[?#]|$)/i);
  if (match) return match[1].toLowerCase();

  // Sometimes the ID has dashes in the URL
  const dashMatch = path.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
  if (dashMatch) return dashMatch[1].replace(/-/g, '').toLowerCase();

  // Last segment might be Title-<id> where id is 32 chars
  const segments = path.split('/').filter(Boolean);
  const last = segments[segments.length - 1] || '';
  const endMatch = last.match(/[a-f0-9]{32}$/i);
  if (endMatch) return endMatch[0].toLowerCase();

  return null;
}

/**
 * Fetch a Notion page by URL or ID.
 * Returns { title, content, pageId } or throws an error.
 */
export async function fetchNotionPage(urlOrId) {
  const pageId = extractPageId(urlOrId);
  if (!pageId) {
    const err = new Error('Invalid Notion URL or page ID');
    err.statusCode = 400;
    throw err;
  }

  // Fetch page metadata for title
  const page = await notionFetchJson(`/pages/${pageId}`, { method: 'GET' });
  const title = pageTitleFromProperties(page?.properties) || 'Untitled';

  // Fetch content
  const content = await getPlainTextFromPage(pageId, { depth: 3, limit: 600 });

  return { title, content, pageId };
}

/**
 * Append blocks to the bottom of a Notion page.
 * Uses PATCH /blocks/{block_id}/children to append without removing existing content.
 *
 * @param {string} pageId - The Notion page ID (also serves as the block ID for appending)
 * @param {Array} blocks - Array of Notion block objects to append
 * @returns {Object} The API response
 */
export async function appendBlocksToPage(pageId, blocks) {
  const id = String(pageId || '').trim();
  if (!id) {
    const err = new Error('Page ID is required');
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(blocks) || blocks.length === 0) {
    const err = new Error('At least one block is required');
    err.statusCode = 400;
    throw err;
  }

  return await notionFetchJson(`/blocks/${encodeURIComponent(id)}/children`, {
    method: 'PATCH',
    body: { children: blocks },
  });
}

/**
 * Create a divider block for Notion.
 */
export function createDividerBlock() {
  return {
    object: 'block',
    type: 'divider',
    divider: {},
  };
}

/**
 * Create a heading block for Notion.
 *
 * @param {string} text - The heading text
 * @param {number} level - Heading level (1, 2, or 3)
 */
export function createHeadingBlock(text, level = 2) {
  const type = `heading_${Math.max(1, Math.min(3, level))}`;
  return {
    object: 'block',
    type,
    [type]: {
      rich_text: [{ type: 'text', text: { content: String(text || '') } }],
    },
  };
}

/**
 * Create a paragraph block for Notion.
 *
 * @param {string} text - The paragraph text
 * @param {string} link - Optional URL to make the text a link
 */
export function createParagraphBlock(text, link = null) {
  const textObj = { content: String(text || '') };
  if (link) textObj.link = { url: link };

  return {
    object: 'block',
    type: 'paragraph',
    paragraph: {
      rich_text: [{ type: 'text', text: textObj }],
    },
  };
}

/**
 * Create an embed block for Notion.
 *
 * @param {string} url - The URL to embed
 */
export function createEmbedBlock(url) {
  return {
    object: 'block',
    type: 'embed',
    embed: {
      url: String(url || ''),
    },
  };
}

/**
 * Create a callout block for Notion (useful for highlighting the embed link).
 *
 * @param {string} text - The callout text
 * @param {string} emoji - The emoji icon (default: 🎯)
 */
export function createCalloutBlock(text, emoji = '🎯') {
  return {
    object: 'block',
    type: 'callout',
    callout: {
      rich_text: [{ type: 'text', text: { content: String(text || '') } }],
      icon: { type: 'emoji', emoji: String(emoji || '🎯') },
    },
  };
}

/**
 * Publish to Notion: append embed blocks to the source page.
 * Adds a divider, heading, and embed block with the presentation URL.
 *
 * @param {string} pageId - The Notion page ID to append to
 * @param {Object} options - Options
 * @param {string} options.embedUrl - The embed URL for the presentation
 * @param {string} options.title - The presentation title (for the heading)
 * @param {string} options.lang - Language for labels ('nl' or 'en-GB')
 * @returns {Object} Result with success status
 */
export async function publishEmbedToNotionPage(pageId, { embedUrl, title, lang = 'nl' } = {}) {
  const id = extractPageId(pageId);
  if (!id) {
    const err = new Error('Invalid Notion page ID');
    err.statusCode = 400;
    throw err;
  }

  if (!embedUrl) {
    const err = new Error('Embed URL is required');
    err.statusCode = 400;
    throw err;
  }

  const headingText = lang === 'nl' ? 'Presentatie' : 'Presentation';
  const linkText = lang === 'nl'
    ? 'Bekijk de presentatie'
    : 'View the presentation';

  const blocks = [
    createDividerBlock(),
    createHeadingBlock(title || headingText, 2),
    createEmbedBlock(embedUrl),
    createParagraphBlock(linkText, embedUrl),
  ];

  const result = await appendBlocksToPage(id, blocks);
  return { success: true, blocksAdded: blocks.length, result };
}


