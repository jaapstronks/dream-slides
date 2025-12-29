import fs from 'node:fs/promises';
import path from 'node:path';

const REPO_ROOT = process.cwd();

const DUMP_PATH = path.join(
  REPO_ROOT,
  'docs',
  'i18n',
  'slide-type-copy-dump.json'
);
const NL_PATH = path.join(REPO_ROOT, 'client', 'i18n', 'nl.json');

function sortObjectByKey(obj) {
  const out = {};
  for (const k of Object.keys(obj).sort()) out[k] = obj[k];
  return out;
}

async function readJson(p) {
  const raw = await fs.readFile(p, 'utf8');
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new Error(`Expected object JSON: ${p}`);
  return data;
}

async function writeJsonPretty(p, obj) {
  const text = JSON.stringify(obj, null, 2) + '\n';
  await fs.writeFile(p, text, 'utf8');
}

async function main() {
  const dump = await readJson(DUMP_PATH);
  const existing = await readJson(NL_PATH);

  const merged = { ...existing };
  let added = 0;
  let updated = 0;

  for (const [k, v] of Object.entries(dump)) {
    if (!k.startsWith('slideType.')) continue;
    const val = typeof v === 'string' ? v : String(v ?? '');
    if (!(k in merged)) {
      merged[k] = val;
      added += 1;
    } else if (merged[k] !== val) {
      merged[k] = val;
      updated += 1;
    }
  }

  await writeJsonPretty(NL_PATH, sortObjectByKey(merged));
  // eslint-disable-next-line no-console
  console.log(
    `[merge] nl.json: added ${added}, updated ${updated} from ${path.relative(
      REPO_ROOT,
      DUMP_PATH
    )}`
  );
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});









