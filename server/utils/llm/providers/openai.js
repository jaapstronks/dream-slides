import { safeJsonParse } from '../../openai/json.js';
import { LlmError } from '../error.js';

export async function requestOpenAiChatCompletionContent({
  apiKey,
  model,
  temperature = 0.2,
  responseFormat = null,
  messages = [],
} = {}) {
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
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
    throw LlmError.fromProviderFailure('openai', resp.status, bodyText, model);
  }

  const parsed = safeJsonParse(bodyText);
  return parsed?.choices?.[0]?.message?.content ?? '';
}











