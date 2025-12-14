function requireEnv(name) {
  const v = process.env[name];
  if (typeof v !== 'string' || !v.trim()) {
    const err = new Error(
      `Missing ${name} in environment (.env).`
    );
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

export async function generateDeckJsonFromRawContent(
  rawContent,
  { userName = '' } = {}
) {
  const apiKey = requireEnv('OPENAI_API');
  const model = (
    process.env.OPENAI_MODEL || 'gpt-4o-mini'
  ).trim();
  userName = String(userName || '').trim();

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
    'Available slide types (use these exact type strings):',
    '- title-slide: content { title (required), subtitle (optional), background (optional: lime|mist) }',
    '- content-slide: content { title (required), layout (optional: two-column|one-column), body (required markdown), background (optional: lime|mist) }',
    '- image-slide: content { image (required URL), caption (optional), layout (optional: full|centered), title (optional), subtitle (optional) }',
    '- image-text-slide: content { image (required URL), imageSide (optional: left|right), title (required), body (required markdown), background (optional: lime|mist) }',
    '- quote-slide: content { quote (required), authorName (required), authorTitle (required) }',
    '- chapter-title-slide: content { title (required) }',
    '- split-partner-title-slide: content { logos (required array of 1-5 URLs), bgImage (optional URL), label (optional), title (required), subtitle (optional) }',
    '',
    'Rules:',
    '- Language: The deck language MUST match the language of the raw content.',
    '  - If the raw content is predominantly Dutch, write ALL slide titles and bodies in Dutch.',
    '  - If the raw content is predominantly English, write ALL slide titles and bodies in English.',
    '  - Do not mix languages within a deck unless the source content itself is clearly bilingual; in that case, choose the predominant language.',
    '  - Keep proper names (people/companies) unchanged.',
    '- The first slide MUST be a title-slide.',
    ...(userName
      ? [
          `- The title-slide.subtitle MUST be exactly: "${userName}"`,
        ]
      : []),
    '- After that, use content-slide for most slides.',
    '- Use MORE slides rather than cramming content: prefer splitting into smaller chunks.',
    '- For each major topic/section, add a chapter-title-slide to announce the topic, THEN immediately follow it with a content-slide that elaborates on that topic.',
    '- A typical structure is: chapter-title-slide (topic) -> 1–3 content-slide(s) (details).',
    '- Quote slides are IMPORTANT for interviews and narrative source text.',
    '  - If the raw content contains anything that can be used as a strong standalone quote (direct quotes, memorable sentences, punchy statements, or especially good answers in an interview), you SHOULD add one or more quote-slide(s).',
    '  - Prefer 2–5 quote slides for a long interview, spaced out between chapters (do not put quote slides back-to-back).',
    '  - Keep a quote-slide quote short enough to fit (roughly 1–3 sentences, max ~260 characters).',
    '  - When possible, use the real speaker name and role from the raw content for authorName/authorTitle.',
    '  - If speaker role/title is missing, infer it from context (company/organization + role). If still unknown, use authorTitle: "Interview".',
    '  - quote-slide format:',
    '    { "type":"quote-slide", "content": { "quote":"...", "authorName":"(required)", "authorTitle":"(required)" } }',
    '- Images: if it is reasonable to expect an image exists (interviewee headshot, company/event photo, product screenshot, location photo), you SHOULD include an image-text-slide.',
    '  - Use it as a visual break + key points: 3–6 bullets max.',
    '  - For interviews, include at least 1 image-text-slide about the interviewee (or the interview topic) near the start of the deck.',
    '  - For long decks, aim for ~1 image-text-slide per 8–10 slides.',
    '  - Alternate imageSide left/right across multiple image-text-slide(s) for variety.',
    '  - If you cannot provide a real image URL, you MUST still provide a valid placeholder URL: "/assets/images/backgrounds/backgroundpic-1.jpg".',
    '  - Add a clear TODO marker in the body (last bullet) so the user knows to replace the image, e.g. "- TODO: replace image".',
    '- Do NOT use split-partner-title-slide unless the input explicitly provides partner logo URLs (logos is required).',
    '- Keep slide titles short and clear.',
    '- For content-slide.body and image-text-slide.body use a safe markdown subset: paragraphs, lists (- or 1.), **bold**, *italic*, links [text](https://...).',
    '- content-slide.layout controls the layout:',
    '  - Use "two-column" for dense slides (lots of bullets and/or multiple paragraphs). This is the default.',
    '  - Use "one-column" for light slides (a few short bullets, or a short paragraph) to keep line-length readable.',
    '  - ALWAYS use "one-column" when the slide body contains a markdown table.',
    '- Markdown pipe tables are supported inside content-slide.body.',
    '- If you include a table, put ONLY the table (or at most a very short intro line) in that slide body, then continue text on a separate slide.',
    '- When you include a table, use content-slide with layout:"one-column" and put a valid markdown pipe table in content-slide.body (header row + separator row + rows).',
    '  Example table body:',
    '  | Column | Value |',
    '  | --- | --- |',
    '  | Item A | 123 |',
    '- For section headings inside slide bodies, use ONLY "## Heading" (not ###).',
    '- IMPORTANT: after any "## Heading" line, add a blank line before starting a list so bullets render correctly.',
    '- Target ~10–18 slides by default (more if the input is very long).',
  ].join('\n');

  const user = [
    'Create a slide deck from the following raw content.',
    'Preserve important details, group related points, and use bullets where appropriate.',
    '',
    'RAW CONTENT:',
    String(rawContent || ''),
  ].join('\n');

  const resp = await fetch(
    'https://api.openai.com/v1/chat/completions',
    {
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
    }
  );

  const bodyText = await resp.text();
  if (!resp.ok) {
    const err = new Error(
      `OpenAI request failed (${resp.status}).`
    );
    err.statusCode = 502;
    err.details = bodyText.slice(0, 5000);
    throw err;
  }

  const parsed = safeJsonParse(bodyText);
  const content = parsed?.choices?.[0]?.message?.content;
  const deck = extractJsonObject(content);
  if (!deck) {
    const err = new Error(
      'OpenAI did not return valid deck JSON.'
    );
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }
  return deck;
}
