import { safeJsonParse } from '../../openai/json.js';

export async function requestMistralChatCompletionContent({
  apiKey,
  model,
  temperature = 0.2,
  responseFormat = null,
  messages = [],
} = {}) {
  // Mistral exposes an OpenAI-compatible chat completions endpoint.
  // (Same messages array shape, Bearer auth).
  const resp = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature,
      ...(responseFormat ? { response_format: responseFormat } : {}),
      messages,
    }),
  });

  const bodyText = await resp.text();
  if (!resp.ok) {
    const err = new Error(`Mistral request failed (${resp.status}).`);
    err.statusCode = 502;
    err.details = bodyText.slice(0, 5000);
    throw err;
  }

  const parsed = safeJsonParse(bodyText);
  return parsed?.choices?.[0]?.message?.content ?? '';
}











