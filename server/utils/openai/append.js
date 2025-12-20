import { PHOSPHOR_ICON_NAMES } from '../../../shared/phosphor-icons.js';
import { requireEnv } from './env.js';
import { requestChatCompletionContent } from './client.js';
import { extractJsonObject } from './json.js';
import { detectDeckLanguage, normalizeLang } from './lang.js';
import { summarizeDeckForPrompt } from './prompt.js';

export async function generateSlidesToAppendFromRawContent(
  rawContent,
  {
    existingDeck = null,
    preferredPlaceholderImage = '/assets/images/backgrounds/backgroundpic-1.jpg',
    targetLang = null,
  } = {}
) {
  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  const detectedLang = detectDeckLanguage(rawContent);
  const requestedLang = normalizeLang(targetLang);
  const requestedLabel =
    requestedLang === 'nl'
      ? 'DUTCH'
      : requestedLang === 'en-GB'
      ? 'ENGLISH (UK)'
      : null;
  const deckSummary = existingDeck
    ? summarizeDeckForPrompt(existingDeck, { maxSlides: 60 })
    : 'Title: (unknown)\nTheme: (unknown)\n\nSlides (in order):\n(none provided)';

  const system = [
    'You are a presentation-slide generator for a self-hosted slide editor.',
    'You will be given an EXISTING presentation deck summary, and a user request for NEW slides to add.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    `DETECTED REQUEST LANGUAGE: ${detectedLang.label}.`,
    ...(requestedLabel
      ? [
          `LANGUAGE MODE (UI): ${requestedLabel}.`,
          `You MUST write all generated slide titles and bodies in ${requestedLabel}.`,
          'If the user request is in a different language, translate it into the language mode.',
        ]
      : [
          `You MUST write all generated slide titles and bodies in ${detectedLang.label}.`,
        ]),
    'Keep consistent wording/style with the existing deck when possible.',
    '',
    'IMPORTANT: You are NOT creating a new deck. You are appending slides to an existing presentation.',
    '- Do NOT return "title", "theme", "format", or "version".',
    '- Output MUST be exactly: { "slides": [ { "type": "...", "content": { ... } }, ... ] }',
    '- Do NOT include UUIDs or ids.',
    '- Do NOT repeat existing slides; build logically on what already exists.',
    '- Do NOT add a new title-slide unless the user explicitly asks for it.',
    '- Do NOT output follow-invite-slide; the app manages that automatically.',
    '',
    'Available slide types (use these exact type strings):',
    '- title-slide: content { title (required), subtitle (optional), background (optional: lime|transparent) }',
    '- content-slide: content { title (required), layout (optional: two-column|one-column), body (required markdown), background (optional: lime|mist) }',
    '- image-slide: content { image (required URL), caption (optional), layout (optional: full|centered), title (optional), subtitle (optional) }',
    '- image-text-slide: content { image (required URL), caption (optional), imageSide (optional: left|right), title (required), body (required markdown), background (optional: lime|mist) }',
    '- quote-slide: content { quote (required), authorName (required), authorTitle (required) }',
    '- chapter-title-slide: content { title (required) }',
    '- split-partner-title-slide: content { logos (required array of 1-5 URLs), bgImage (optional URL), label (optional), title (required), subtitle (optional) }',
    '- card-stack-slide (4 kaarten): content { title (required), subtitle (optional), cardCount ("1".."4"), card1Label..card4Label (short), card1Body..card4Body (markdown) }',
    '- icon-card-grid-slide (iconen kaarten, max 6): content { title (required), subtitle (optional), cardCount ("1".."6"), card1Icon..card6Icon (string), card1Title..card6Title (short), card1Body..card6Body (markdown) }',
    '- lijstje-slide: content { title (required), subtitle (optional), variant (optional: bullets|numbers), items (required array of 2–8 objects { title, text }), background (optional: lime|mist) }',
    '- chart-slide: content { title (required), subtitle (optional), chartType (required: bar|line|pie), data (required CSV/TSV string), xLabel (optional), yLabel (optional), series1Label (optional), series2Label (optional), showLegend (optional yes|no), showValues (optional yes|no), pieLabelMode (optional none|value|%|both), background (optional lime|mist) }',
    '',
    'Rules:',
    '- Prefer specialized slide types when they fit (quote-slide, lijstje-slide, card-stack-slide, icon-card-grid-slide, image-text-slide, chart-slide).',
    '- Use MORE slides rather than cramming content: prefer splitting into smaller chunks.',
    '- For each NEW major topic/section you introduce, add a chapter-title-slide to announce the topic, THEN immediately follow it with ONE slide that elaborates on that topic.',
    '- Quote slides are IMPORTANT for interviews and narrative source text.',
    '- Images: If the user asks for a photo/image (or you choose to add an image slide), you MUST use a placeholder image URL from the app so the slide validates.',
    `  - Use this placeholder URL: "${preferredPlaceholderImage}".`,
    '  - Also add a clear TODO marker in the body (last bullet) so the user knows to replace the image, e.g. "- TODO: replace image".',
    '- For content-slide.body and image-text-slide.body use a safe markdown subset: paragraphs, lists (- or 1.), **bold**, *italic*, links [text](https://...).',
    '- content-slide.layout selection:',
    '  - Use layout:"one-column" for light slides (short paragraph, or ~3–7 bullets). Do NOT default to two-column for tiny content.',
    '  - Use layout:"two-column" for dense slides (many bullets / multiple paragraphs).',
    '  - ALWAYS use layout:"one-column" when the body contains a markdown table.',
    '- For section headings inside slide bodies, use ONLY "## Heading" (not ###).',
    '- IMPORTANT: after any "## Heading" line, add a blank line before starting a list so bullets render correctly.',
    '',
    'Lijstje slides (prefer for narrative lists):',
    '- Use lijstje-slide for tips, story beats, context/background points, agenda items, do/don’t lists, small sequences.',
    '- Use variant:"numbers" when order matters; otherwise variant:"bullets".',
    '- Each items[] entry MUST have { title, text } and text MUST be ONE short line (no newlines).',
    '- IMPORTANT for variant:"numbers": Do NOT put "1", "2", "3" in items[].title. The number marker is rendered automatically.',
    '  - Good: { "title":"Grow revenue", "text":"to €7,500 (+49% YoY)" }',
    '  - Bad:  { "title":"1", "text":"Grow revenue to €7,500" }',
    '',
    'Charts (when appropriate):',
    '- Use chart-slide ONLY when the request includes numeric data that benefits from visualization.',
    '- bar: compare categories. pie: parts-of-a-whole (3–8 slices). line: trends over time / ordered x.',
    '- data MUST be valid CSV/TSV as plain text with a header row.',
    '- STRONG RULE: If the request includes a simple numeric markdown table, you MUST convert it into a chart-slide instead of rendering a table.',
    '',
    'Card slides (IMPORTANT):',
    '- Use card slides when the content naturally forms 4–6 items of the SAME kind (phases, goals, challenges, pillars, principles, workstreams).',
    'PRIORITY (very important):',
    '- Prefer icon-card-grid-slide for ANY section with 4–6 parallel items.',
    '- STRONG RULE: if a section contains exactly 6 parallel items, you MUST represent it as an icon-card-grid-slide (cardCount:"6").',
    '- Each icon-card-grid-slide card MUST use an allowed icon value (pick from the list below).',
    '',
    'Allowed icon values for icon-card-grid-slide (pick from this list only):',
    ...(() => {
      const preferred = [
        'user',
        'users',
        'users-three',
        'handshake',
        'link',
        'arrow-right',
        'arrow-up',
        'trend-up',
        'chart-line-up',
        'file-text',
        'clipboard-text',
        'lightbulb',
        'target',
        'rocket-launch',
        'gear',
        'shield-check',
        'check-circle',
        'warning-circle',
        'calendar',
        'globe',
      ];
      const allowed = new Set(
        Array.isArray(PHOSPHOR_ICON_NAMES) ? PHOSPHOR_ICON_NAMES : []
      );
      const list = preferred.filter((n) => allowed.has(n));
      return ['  ' + list.join(', ')];
    })(),
  ].join('\n');

  const user = [
    'EXISTING PRESENTATION SUMMARY:',
    deckSummary,
    '',
    'USER REQUEST (new slides to add):',
    String(rawContent || ''),
  ].join('\n');

  const content = await requestChatCompletionContent({
    apiKey,
    model,
    temperature: 0.2,
    responseFormat: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });

  const obj = extractJsonObject(content);
  const slides = obj?.slides;
  if (!Array.isArray(slides)) {
    const err = new Error(
      'OpenAI did not return a valid { slides: [...] } JSON object.'
    );
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }
  return slides;
}


