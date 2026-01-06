import { LlmError } from '../error.js';

function coerceClaudeText(body) {
  const parts = Array.isArray(body?.content) ? body.content : [];
  const texts = parts
    .map((p) => (p && p.type === 'text' ? p.text : ''))
    .filter((t) => typeof t === 'string' && t.length);
  return texts.join('');
}

function openAiMessagesToClaude({ messages = [] } = {}) {
  const sys = [];
  const out = [];

  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || typeof m !== 'object') continue;
    const role = typeof m.role === 'string' ? m.role : '';
    const content = typeof m.content === 'string' ? m.content : '';
    if (!content) continue;
    if (role === 'system') {
      sys.push(content);
      continue;
    }
    if (role === 'user' || role === 'assistant') {
      out.push({ role, content });
    }
  }

  return {
    system: sys.join('\n\n').trim() || null,
    messages: out,
  };
}

export async function requestClaudeMessagesContent({
  apiKey,
  model,
  temperature = 0.2,
  maxTokens = 4096,
  messages = [],
} = {}) {
  const mapped = openAiMessagesToClaude({ messages });
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: Math.max(1, Number(maxTokens || 0) || 4096),
      temperature,
      ...(mapped.system ? { system: mapped.system } : {}),
      messages: mapped.messages,
    }),
  });

  const bodyText = await resp.text();
  if (!resp.ok) {
    throw LlmError.fromProviderFailure('claude', resp.status, bodyText, model);
  }

  let parsed = null;
  try {
    parsed = JSON.parse(bodyText);
  } catch (e) {
    console.warn('[Claude] Failed to parse response JSON:', e.message);
    parsed = null;
  }
  return coerceClaudeText(parsed) || '';
}











