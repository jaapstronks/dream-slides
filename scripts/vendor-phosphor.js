import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHOSPHOR_ICON_NAMES } from '../shared/phosphor-icons.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function ensureDir(p) {
  await fs.mkdir(p, { recursive: true });
}

async function main() {
  const destDir = path.join(
    repoRoot,
    'client',
    'vendor',
    'phosphor-icons',
    'regular'
  );
  await ensureDir(destDir);

  // The @phosphor-icons/core package has varied layouts between versions.
  // Try a few known locations for regular SVG assets.
  const candidates = [
    path.join(
      repoRoot,
      'node_modules',
      '@phosphor-icons',
      'core',
      'assets',
      'regular'
    ),
    path.join(
      repoRoot,
      'node_modules',
      '@phosphor-icons',
      'core',
      'assets',
      'regular',
      'svg'
    ),
    path.join(
      repoRoot,
      'node_modules',
      '@phosphor-icons',
      'core',
      'raw',
      'regular'
    ),
  ];

  let srcDir = '';
  for (const c of candidates) {
    if (await exists(c)) {
      srcDir = c;
      break;
    }
  }

  if (!srcDir) {
    throw new Error(
      'Could not find @phosphor-icons/core regular SVG directory. Did npm install run?'
    );
  }

  const copied = [];
  const missing = [];
  for (const name of PHOSPHOR_ICON_NAMES) {
    const src = path.join(srcDir, `${name}.svg`);
    const dst = path.join(destDir, `${name}.svg`);
    if (!(await exists(src))) {
      missing.push(name);
      continue;
    }
    await fs.copyFile(src, dst);
    copied.push(name);
  }

  // Write a small manifest (useful for debugging & future UI improvements).
  const manifestPath = path.join(
    repoRoot,
    'client',
    'vendor',
    'phosphor-icons',
    'manifest.json'
  );
  await ensureDir(path.dirname(manifestPath));
  await fs.writeFile(
    manifestPath,
    JSON.stringify(
      {
        sourceDir: path.relative(repoRoot, srcDir),
        destDir: path.relative(repoRoot, destDir),
        copied,
        missing,
      },
      null,
      2
    ),
    'utf8'
  );

  // eslint-disable-next-line no-console
  console.log(
    `Vendored ${
      copied.length
    } Phosphor icons to ${path.relative(repoRoot, destDir)}`
  );
  if (missing.length) {
    // eslint-disable-next-line no-console
    console.warn(
      `Missing ${
        missing.length
      } icons (not found in package): ${missing.join(', ')}`
    );
  }
}

await main();

















