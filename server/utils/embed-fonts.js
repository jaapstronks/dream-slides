import fs from 'node:fs/promises';
import path from 'node:path';

function stripFontFaceBlocks(cssText) {
  return String(cssText || '').replace(/@font-face\s*\{[\s\S]*?\}\s*/g, '');
}

async function readFontAsDataUrl(repoRoot, relPath, mime = 'font/woff2') {
  const abs = path.join(repoRoot, relPath);
  const buf = await fs.readFile(abs);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export async function buildEmbeddedFontCss(repoRoot, theme = null) {
  // These will be inlined into export HTML so opening the exported file via
  // `file://` still works (no network, no local-path fetches).
  const fonts = Array.isArray(theme?.embedFonts) ? theme.embedFonts : null;
  const list =
    fonts && fonts.length
      ? fonts
      : [
          // Back-compat default (CIIIC)
          {
            family: 'GT America Extended',
            path: path.join('assets', 'fonts', 'GT-America-Extended-Medium.woff2'),
            weight: 500,
            style: 'normal',
          },
          {
            family: 'JetBrains Mono',
            path: path.join('assets', 'fonts', 'JetBrainsMono-Medium.woff2'),
            weight: 500,
            style: 'normal',
          },
        ];

  const blocks = [];
  for (const f of list) {
    const family = String(f?.family || '').trim();
    const relPath = String(f?.path || '').trim();
    if (!family || !relPath) continue;
    const weight = Number(f?.weight || 400) || 400;
    const style = String(f?.style || 'normal');
    const dataUrl = await readFontAsDataUrl(repoRoot, relPath);
    blocks.push(`
@font-face {
  font-family: '${family.replace(/'/g, "\\'")}';
  src: url('${dataUrl}') format('woff2');
  font-weight: ${weight};
  font-style: ${style};
  font-display: swap;
}`.trim());
  }
  return blocks.join('\n');
}

export function stripFontFacesFromCss(cssText) {
  return stripFontFaceBlocks(cssText);
}


