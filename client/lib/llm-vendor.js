const LS_KEY = 'sb.llmVendor';

export function normalizeLlmVendor(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (s === 'openai' || s === 'claude' || s === 'mistral') return s;
  return null;
}

export function readPreferredLlmVendor() {
  try {
    return normalizeLlmVendor(localStorage.getItem(LS_KEY));
  } catch {
    return null;
  }
}

export function writePreferredLlmVendor(vendor) {
  const v = normalizeLlmVendor(vendor);
  try {
    if (!v) localStorage.removeItem(LS_KEY);
    else localStorage.setItem(LS_KEY, v);
  } catch {
    // ignore
  }
}

export async function fetchLlmStatus(api) {
  try {
    return await api('/api/ai/vendors');
  } catch {
    return null;
  }
}

export function pickInitialVendor(status) {
  const stored = readPreferredLlmVendor();
  const configured = Array.isArray(status?.configuredVendors)
    ? status.configuredVendors
    : [];
  const defaultVendor = normalizeLlmVendor(status?.defaultVendor);

  if (stored && configured.includes(stored)) return stored;
  if (defaultVendor && configured.includes(defaultVendor)) return defaultVendor;
  const first = normalizeLlmVendor(configured[0]);
  return first || stored || defaultVendor || null;
}

export function labelForVendor(v) {
  const s = normalizeLlmVendor(v);
  if (s === 'openai') return 'OpenAI';
  if (s === 'claude') return 'Claude';
  if (s === 'mistral') return 'Mistral';
  return String(v || '');
}


