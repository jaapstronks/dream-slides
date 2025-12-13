import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

function uploadsDir(repoRoot) {
  return path.join(repoRoot, 'server', 'uploads');
}

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

export async function saveUploadFromDataUrl(repoRoot, dataUrl, originalName) {
  const { mime, base64 } = parseDataUrl(dataUrl);
  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    const err = new Error(`Unsupported image type: ${mime}`);
    err.statusCode = 400;
    throw err;
  }

  const buf = Buffer.from(base64, 'base64');
  const maxBytes = 10 * 1024 * 1024;
  if (buf.length > maxBytes) {
    const err = new Error('Image too large (max 10MB)');
    err.statusCode = 400;
    throw err;
  }

  const dir = uploadsDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });

  const safeBase =
    (typeof originalName === 'string' ? originalName : '')
      .split('/')
      .pop()
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .slice(0, 40) || 'image';

  const filename = `${safeBase}-${crypto.randomUUID()}.${ext}`;
  const absolutePath = path.join(dir, filename);
  await fs.writeFile(absolutePath, buf);

  return {
    filename,
    url: `/uploads/${filename}`,
    mime,
    bytes: buf.length,
  };
}

function parseDataUrl(dataUrl) {
  // data:<mime>;base64,<...>
  const m = String(dataUrl).match(/^data:([^;]+);base64,(.*)$/);
  if (!m) {
    const err = new Error('Invalid data URL (expected data:<mime>;base64,...)');
    err.statusCode = 400;
    throw err;
  }
  return { mime: m[1], base64: m[2] };
}


