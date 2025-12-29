function truthy(v) {
  const s = String(v || '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes' || s === 'on';
}

export function getClientIp(req) {
  const trustProxy = truthy(process.env.TRUST_PROXY);
  if (trustProxy) {
    const xf = String(req.headers?.['x-forwarded-for'] || '').trim();
    if (xf) return xf.split(',')[0].trim();
  }
  const ra = String(req.socket?.remoteAddress || '').trim();
  return ra || 'unknown';
}

// Very small in-memory token bucket limiter (good enough for a single-instance demo).
// Not suitable for multi-instance without shared storage.
const buckets = new Map();

export function allowRequest(key, { capacity, refillPerSec }) {
  const cap = Math.max(1, Number(capacity || 0) || 1);
  const rps = Math.max(0.001, Number(refillPerSec || 0) || 1);
  const now = Date.now();

  let b = buckets.get(key);
  if (!b) {
    b = { tokens: cap, last: now };
    buckets.set(key, b);
  }

  const elapsedSec = (now - b.last) / 1000;
  b.last = now;
  b.tokens = Math.min(cap, b.tokens + elapsedSec * rps);

  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}











