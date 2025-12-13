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

export async function buildEmbeddedFontCss(repoRoot) {
  // Keep this tiny & deterministic: only fonts that the app uses.
  // These will be inlined into export HTML so opening the exported file via
  // `file://` still works (no network, no local-path fetches).
  const gt = await readFontAsDataUrl(repoRoot, path.join('assets', 'fonts', 'GT-America-Extended-Medium.woff2'));
  const jet = await readFontAsDataUrl(repoRoot, path.join('assets', 'fonts', 'JetBrainsMono-Medium.woff2'));

  return `
@font-face {
  font-family: 'GT America Extended';
  src: url('${gt}') format('woff2');
  font-weight: 500;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'JetBrains Mono';
  src: url('${jet}') format('woff2');
  font-weight: 500;
  font-style: normal;
  font-display: swap;
}
`.trim();
}

export function stripFontFacesFromCss(cssText) {
  return stripFontFaceBlocks(cssText);
}


