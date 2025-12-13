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
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, text, href) => {
    const safeText = escapeHtml(text);
    const safeHref = escapeHtml(href);
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeText}</a>`;
  });

  // Bold + italic. Keep simple, non-nested.
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

export function markdownToSafeHtml(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');

  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    // Skip blank lines
    if (!lines[i].trim()) {
      i += 1;
      continue;
    }

    // Unordered list
    if (/^\s*-\s+/.test(lines[i])) {
      const items = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*-\s+/, ''));
        i += 1;
      }
      blocks.push(`<ul>${items.map((it) => `<li>${inlineFormat(it)}</li>`).join('')}</ul>`);
      continue;
    }

    // Ordered list: "1. foo"
    if (/^\s*\d+\.\s+/.test(lines[i])) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(`<ol>${items.map((it) => `<li>${inlineFormat(it)}</li>`).join('')}</ol>`);
      continue;
    }

    // Paragraph: consume until blank line
    const para = [];
    while (i < lines.length && lines[i].trim()) {
      para.push(lines[i]);
      i += 1;
    }
    const text = para.join(' ').replace(/\s+/g, ' ').trim();
    blocks.push(`<p>${inlineFormat(text)}</p>`);
  }

  return blocks.join('\n');
}


