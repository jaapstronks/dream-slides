export function sseWrite(res, { event, data } = {}) {
  if (!res?.writable || res.writableEnded) return;
  if (event) res.write(`event: ${event}\n`);
  if (data != null) {
    const payload =
      typeof data === 'string' ? data : JSON.stringify(data);
    res.write(`data: ${payload}\n`);
  }
  res.write('\n');
}

export function sseComment(res, comment) {
  if (!res?.writable || res.writableEnded) return;
  res.write(
    `: ${String(comment || '').replace(/\n/g, ' ')}\n\n`
  );
}













