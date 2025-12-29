export async function copyToClipboard(text) {
  const t = String(text ?? '');
  try {
    await navigator.clipboard?.writeText?.(t);
    return true;
  } catch {
    // Fallback: execCommand (best-effort for older Safari / blocked clipboard API)
    try {
      const ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }
}













