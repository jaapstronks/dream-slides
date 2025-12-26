import { optionalEnv, requireEnv } from './env.js';
import { sandboxEnabled } from '../../config/sandbox.js';

const KNOWN_VENDORS = /** @type {const} */ (['openai', 'claude', 'mistral']);

export function normalizeLlmVendor(vendor) {
  if (typeof vendor !== 'string') return null;
  const v = vendor.trim().toLowerCase();
  if (!v) return null;
  if (v === 'openai' || v === 'claude' || v === 'mistral') return v;
  return null;
}

export function listConfiguredVendors() {
  const out = [];
  if (optionalEnv('OPENAI_API')) out.push('openai');
  if (optionalEnv('CLAUDE_API')) out.push('claude');
  if (optionalEnv('MISTRAL_API')) out.push('mistral');
  return out;
}

export function detectDefaultVendor() {
  // Sandbox stance: only allow Mistral (to keep costs and governance predictable).
  if (sandboxEnabled()) {
    if (optionalEnv('MISTRAL_API')) return 'mistral';
    return null;
  }
  const explicit = normalizeLlmVendor(optionalEnv('LLM_VENDOR'));
  if (explicit) return explicit;
  // Back-compat: OPENAI-only setups should keep working without changes.
  if (optionalEnv('OPENAI_API')) return 'openai';
  if (optionalEnv('CLAUDE_API')) return 'claude';
  if (optionalEnv('MISTRAL_API')) return 'mistral';
  return null;
}

export function getLlmConfig({ vendor = null } = {}) {
  const normalized = normalizeLlmVendor(vendor);
  if (vendor != null && typeof vendor === 'string' && vendor.trim() && !normalized) {
    const err = new Error(
      `Invalid LLM vendor "${vendor}". Expected "openai", "claude", or "mistral".`
    );
    err.statusCode = 400;
    throw err;
  }

  // Sandbox stance: enforce Mistral-only even if clients request another vendor.
  if (sandboxEnabled()) {
    if (normalized && normalized !== 'mistral') {
      const err = new Error('Sandbox mode only supports the Mistral LLM vendor.');
      err.statusCode = 400;
      throw err;
    }
    return {
      vendor: 'mistral',
      apiKey: requireEnv('MISTRAL_API'),
      model: (optionalEnv('MISTRAL_MODEL') || 'mistral-small-latest').trim(),
    };
  }

  const resolved = normalized || detectDefaultVendor();
  if (!resolved) {
    const err = new Error(
      'No LLM vendor configured. Set OPENAI_API, CLAUDE_API, or MISTRAL_API in .env.'
    );
    err.statusCode = 400;
    throw err;
  }

  if (resolved === 'openai') {
    return {
      vendor: 'openai',
      apiKey: requireEnv('OPENAI_API'),
      model: (optionalEnv('OPENAI_MODEL') || 'gpt-4o-mini').trim(),
    };
  }

  if (resolved === 'claude') {
    return {
      vendor: 'claude',
      apiKey: requireEnv('CLAUDE_API'),
      model: (optionalEnv('CLAUDE_MODEL') || 'claude-3-5-haiku-20241022').trim(),
    };
  }

  if (resolved === 'mistral') {
    return {
      vendor: 'mistral',
      apiKey: requireEnv('MISTRAL_API'),
      model: (optionalEnv('MISTRAL_MODEL') || 'mistral-small-latest').trim(),
    };
  }

  // Should never happen; keep it explicit for safety.
  const err = new Error(`Unsupported LLM vendor: ${String(resolved)}`);
  err.statusCode = 400;
  throw err;
}

export function getLlmStatus() {
  const configuredVendors = listConfiguredVendors();
  const defaultVendor = detectDefaultVendor();
  if (sandboxEnabled()) {
    const only = configuredVendors.includes('mistral') ? ['mistral'] : [];
    return {
      knownVendors: ['mistral'],
      configuredVendors: only,
      defaultVendor: defaultVendor === 'mistral' ? 'mistral' : null,
    };
  }
  return {
    knownVendors: [...KNOWN_VENDORS],
    configuredVendors,
    defaultVendor,
  };
}


