function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function inlineFormat(s) {
  // Start from escaped text; then allow a tiny safe subset.
  let out = escapeHtml(s);

  // Links: [text](https://example.com)
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_m, text, href) => {
      const safeText = escapeHtml(text);
      const safeHref = escapeHtml(href);
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeText}</a>`;
    }
  );

  // Bold + italic. Keep simple, non-nested.
  out = out.replace(
    /\*\*([^*]+)\*\*/g,
    '<strong>$1</strong>'
  );
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

// Exported so slide types / editor UIs can reuse the exact same safe inline formatting.
export function inlineMarkdownToSafeHtml(s) {
  return inlineFormat(s);
}

function splitTableRow(line) {
  let s = String(line || '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function isTableHeaderLine(line) {
  const s = String(line || '').trim();
  if (!s) return false;
  if (!s.includes('|')) return false;
  const cells = splitTableRow(s);
  return (
    cells.length >= 2 &&
    cells.some((c) => c.trim().length > 0)
  );
}

function isTableSeparatorLine(line) {
  const s = String(line || '').trim();
  if (!s) return false;
  if (!s.includes('-')) return false;
  if (!s.includes('|')) return false;
  const parts = splitTableRow(s);
  if (parts.length < 2) return false;
  return parts.every((p) =>
    /^:?-{3,}:?$/.test(p.replace(/\s+/g, ''))
  );
}

export function markdownToSafeHtml(markdown) {
  const lines = String(markdown || '')
    .replace(/\r\n/g, '\n')
    .split('\n');

  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    // Skip blank lines
    if (!lines[i].trim()) {
      i += 1;
      continue;
    }

    // Markdown tables (pipe tables)
    // Example:
    // | Col A | Col B |
    // | --- | --- |
    // | Val | Val |
    if (
      isTableHeaderLine(lines[i]) &&
      isTableSeparatorLine(lines[i + 1] || '')
    ) {
      const headerCells = splitTableRow(lines[i]);
      const colCount = headerCells.length;
      i += 2; // skip header + separator

      const rows = [];
      while (
        i < lines.length &&
        String(lines[i] || '').trim() &&
        String(lines[i] || '').includes('|')
      ) {
        const cells = splitTableRow(lines[i]);
        // Normalize to header column count
        const normalized = Array.from(
          { length: colCount },
          (_v, idx) =>
            cells[idx] == null ? '' : String(cells[idx])
        );
        rows.push(normalized);
        i += 1;
      }

      const thead = `<thead><tr>${headerCells
        .slice(0, colCount)
        .map((c) => `<th>${inlineFormat(c)}</th>`)
        .join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (r) =>
            `<tr>${r
              .map((c) => `<td>${inlineFormat(c)}</td>`)
              .join('')}</tr>`
        )
        .join('')}</tbody>`;
      blocks.push(
        `<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`
      );
      continue;
    }

    // Headings (limited support)
    // - Use "## " as a section heading inside slide bodies (renders as bold body text).
    // - Treat "# " and "### " as plain bold body text as well (we don't support true h1/h3 in slides).
    if (
      /^\s*##\s+/.test(lines[i]) ||
      /^\s*#\s+/.test(lines[i]) ||
      /^\s*###\s+/.test(lines[i])
    ) {
      const raw = lines[i].replace(/^\s*#{1,3}\s+/, '');
      const cls = /^\s*##\s+/.test(lines[i])
        ? 'md-h2'
        : 'md-h3';
      blocks.push(
        `<p class="${cls}">${inlineFormat(raw)}</p>`
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^\s*-\s+/.test(lines[i])) {
      const items = [];
      while (
        i < lines.length &&
        /^\s*-\s+/.test(lines[i])
      ) {
        items.push(lines[i].replace(/^\s*-\s+/, ''));
        i += 1;
      }
      blocks.push(
        `<ul>${items
          .map((it) => `<li>${inlineFormat(it)}</li>`)
          .join('')}</ul>`
      );
      continue;
    }

    // Ordered list: "1. foo"
    if (/^\s*\d+\.\s+/.test(lines[i])) {
      const items = [];
      while (
        i < lines.length &&
        /^\s*\d+\.\s+/.test(lines[i])
      ) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        `<ol>${items
          .map((it) => `<li>${inlineFormat(it)}</li>`)
          .join('')}</ol>`
      );
      continue;
    }

    // Paragraph: consume until blank line or a new block starter (list/heading)
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*-\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*#{1,3}\s+/.test(lines[i]) &&
      !(
        isTableHeaderLine(lines[i]) &&
        isTableSeparatorLine(lines[i + 1] || '')
      )
    ) {
      para.push(lines[i]);
      i += 1;
    }
    const text = para.join(' ').replace(/\s+/g, ' ').trim();
    blocks.push(`<p>${inlineFormat(text)}</p>`);
  }

  return blocks.join('\n');
}

export function parseMarkdownTable(markdown) {
  // Parse the *first* pipe table found in the input.
  // Returns { header: string[], rows: string[][], colCount: number } or null.
  const lines = String(markdown || '')
    .replace(/\r\n/g, '\n')
    .split('\n');

  for (let i = 0; i < lines.length - 1; i += 1) {
    if (
      isTableHeaderLine(lines[i]) &&
      isTableSeparatorLine(lines[i + 1] || '')
    ) {
      const header = splitTableRow(lines[i]);
      const colCount = Math.max(1, header.length);
      i += 2; // skip header + separator

      const rows = [];
      while (
        i < lines.length &&
        String(lines[i] || '').trim() &&
        String(lines[i] || '').includes('|')
      ) {
        const cells = splitTableRow(lines[i]);
        const normalized = Array.from(
          { length: colCount },
          (_v, idx) => (cells[idx] == null ? '' : String(cells[idx]))
        );
        rows.push(normalized);
        i += 1;
      }

      return { header, rows, colCount };
    }
  }
  return null;
}
