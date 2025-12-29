function $(id) {
  return document.getElementById(id);
}

const form = $('goForm');
const input = $('goCode');
const submit = $('goSubmit');
const errorEl = $('goError');

function setError(msg) {
  errorEl.textContent = msg ? String(msg) : '';
}

function sanitizeCode(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 4);
}

input?.addEventListener('input', () => {
  const next = sanitizeCode(input.value);
  if (input.value !== next) input.value = next;
  setError('');
});

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  setError('');

  const code = sanitizeCode(input?.value || '');
  if (code.length !== 4) {
    setError('Enter a 4-letter code.');
    input?.focus?.();
    return;
  }

  submit.disabled = true;
  const prevText = submit.textContent;
  submit.textContent = 'Loading…';

  try {
    const res = await fetch(`/api/follow-codes/${encodeURIComponent(code)}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && typeof data.followUrl === 'string' && data.followUrl) {
      window.location.href = data.followUrl;
      return;
    }
    setError((data && data.error) || 'Code not found or expired.');
  } catch {
    setError('Network error. Please try again.');
  } finally {
    submit.disabled = false;
    submit.textContent = prevText || 'Continue';
  }
});

try {
  input?.focus?.();
} catch {
  // ignore
}








