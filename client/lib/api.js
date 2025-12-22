export async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      try {
        const obj = await res.json();
        const msg =
          (obj && typeof obj === 'object' && (obj.details || obj.error)) ||
          null;
        throw new Error(
          (typeof msg === 'string' && msg.trim()) ||
            `Request failed (${res.status})`
        );
      } catch (e) {
        // If parsing fails, fall back to plain text
      }
    }
    const body = await res.text();
    throw new Error((body && body.trim()) || `Request failed (${res.status})`);
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return await res.json();
  return await res.text();
}


