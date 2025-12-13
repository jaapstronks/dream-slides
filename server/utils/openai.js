function requireEnv(name) {
  const v = process.env[name];
  if (typeof v !== 'string' || !v.trim()) {
    const err = new Error(`Missing ${name} in environment (.env).`);
    err.statusCode = 400;
    throw err;
  }
  return v.trim();
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractJsonObject(text) {
  // Try direct JSON first, then a minimal "find first {...}" fallback.
  const direct = safeJsonParse(text);
  if (direct && typeof direct === 'object') return direct;

  const s = String(text || '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const maybe = safeJsonParse(s.slice(start, end + 1));
    if (maybe && typeof maybe === 'object') return maybe;
  }
  return null;
}

export async function generateDeckJsonFromRawContent(rawContent) {
  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  const system = [
    'You are a presentation-deck generator for a self-hosted slide editor.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    'Output MUST match this portable deck format:',
    '{',
    '  "format": "slidecreator.deck",',
    '  "version": 1,',
    '  "title": "Presentation Title",',
    '  "theme": "default",',
    '  "slides": [',
    '    { "type": "title-slide", "content": { "title": "...", "subtitle": "...", "background": "lime|mist" } },',
    '    { "type": "content-slide", "content": { "title": "...", "body": "markdown", "background": "lime|mist" } }',
    '  ]',
    '}',
    '',
    'Rules:',
    '- The first slide MUST be a title-slide.',
    '- After that, use content-slide for most slides.',
    '- You MAY use quote-slide when appropriate:',
    '  { "type":"quote-slide", "content": { "quote":"...", "authorName":"(required)", "authorTitle":"(required)" } }',
    '- Do NOT use image-slide or image-text-slide (images cannot be generated here).',
    '- Keep slide titles short and clear.',
    '- For content-slide.body use a safe markdown subset: paragraphs, lists (- or 1.), **bold**, *italic*, links [text](https://...).',
    '- Keep to ~6–12 slides unless the input is very long.',
  ].join('\n');

  const user = [
    'Create a slide deck from the following raw content.',
    'Preserve important details, group related points, and use bullets where appropriate.',
    '',
    'RAW CONTENT:',
    String(rawContent || ''),
  ].join('\n');

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });

  const bodyText = await resp.text();
  if (!resp.ok) {
    const err = new Error(`OpenAI request failed (${resp.status}).`);
    err.statusCode = 502;
    err.details = bodyText.slice(0, 5000);
    throw err;
  }

  const parsed = safeJsonParse(bodyText);
  const content = parsed?.choices?.[0]?.message?.content;
  const deck = extractJsonObject(content);
  if (!deck) {
    const err = new Error('OpenAI did not return valid deck JSON.');
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }
  return deck;
}


