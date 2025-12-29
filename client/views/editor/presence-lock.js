export function attachPresentationPresenceLock({
  api,
  id,
  onPresenceText,
} = {}) {
  if (!api || !id) return () => {};

  let timer = null;
  let isHolder = false;
  let stopped = false;

  const setPresence = (t) => {
    try {
      onPresenceText?.(String(t || ''));
    } catch {
      // ignore
    }
  };

  const fetchStatus = async () => {
    const resp = await api(`/api/presentations/${id}/lock`);
    const lock = resp?.lock || null;
    if (!lock) {
      setPresence('');
      return;
    }
    const who = String(lock?.holderName || lock?.holderEmail || '').trim();
    setPresence(who ? `Bewerkt door ${who}` : 'Bewerkt door iemand anders');
  };

  const acquire = async () => {
    try {
      const resp = await api(`/api/presentations/${id}/lock/acquire`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (resp?.ok) {
        isHolder = true;
        setPresence('');
        return;
      }
      isHolder = false;
      await fetchStatus();
    } catch {
      // If acquire fails (likely held by someone else), show status.
      isHolder = false;
      await fetchStatus();
    }
  };

  const refresh = async () => {
    try {
      const resp = await api(`/api/presentations/${id}/lock/refresh`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (resp?.ok) {
        isHolder = true;
        setPresence('');
        return;
      }
      // Lost lock; show who holds it.
      isHolder = false;
      await fetchStatus();
    } catch {
      isHolder = false;
      await fetchStatus();
    }
  };

  const release = async () => {
    try {
      await api(`/api/presentations/${id}/lock/release`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } catch {
      // ignore (TTL will clear it)
    }
  };

  const tick = async () => {
    if (stopped) return;
    if (isHolder) await refresh();
    else await fetchStatus();
  };

  const start = async () => {
    await acquire();
    timer = setInterval(() => {
      tick().catch(() => {});
    }, 45 * 1000);
  };

  const onBeforeUnload = () => {
    // Best-effort; TTL is the real cleanup.
    if (isHolder) release().catch(() => {});
  };
  window.addEventListener('beforeunload', onBeforeUnload);

  start().catch(() => {});

  return () => {
    stopped = true;
    window.removeEventListener('beforeunload', onBeforeUnload);
    if (timer) clearInterval(timer);
    timer = null;
    if (isHolder) release().catch(() => {});
    setPresence('');
  };
}











