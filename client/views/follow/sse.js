export function createFollowSse({
  presentationId,
  getCopy,
  statusEl,
  onStatusEvent,
  onStateEvent,
  onInteractionStateEvent,
} = {}) {
  let es = null;

  const connect = () => {
    if (es) return;
    es = new EventSource(
      `/api/follow/${encodeURIComponent(presentationId)}/events`
    );
    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        onStatusEvent?.(data);
      } catch {
        // ignore
      }
    });
    es.addEventListener('state', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        onStateEvent?.(data);
      } catch {
        // ignore
      }
    });
    es.addEventListener('interactionState', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        onInteractionStateEvent?.(data);
      } catch {
        // ignore
      }
    });
    es.addEventListener('close', () => {
      try {
        es?.close?.();
      } catch {}
      es = null;
    });
    es.addEventListener('error', () => {
      // Browser auto-reconnects; keep a friendly status.
      const copy = getCopy?.();
      if (statusEl && copy?.connecting)
        statusEl.textContent = copy.connecting;
      // Some browsers/mobile contexts can silently wedge EventSource.
      // Close + retry so slide updates keep flowing.
      try {
        es?.close?.();
      } catch {}
      es = null;
      setTimeout(() => {
        if (!es) connect();
      }, 1200);
    });
  };

  const destroy = () => {
    if (!es) return;
    try {
      es.close();
    } catch {}
    es = null;
  };

  return { connect, destroy };
}


