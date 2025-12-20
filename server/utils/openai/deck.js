import { PHOSPHOR_ICON_NAMES } from '../../../shared/phosphor-icons.js';
import { requireEnv } from './env.js';
import { requestChatCompletionContent } from './client.js';
import { extractJsonObject } from './json.js';
import { detectDeckLanguage, normalizeLang } from './lang.js';

export async function generateDeckJsonFromRawContent(
  rawContent,
  { userName = '', targetLang = null } = {}
) {
  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
  userName = String(userName || '').trim();

  const detectedLang = detectDeckLanguage(rawContent);
  const requestedLang = normalizeLang(targetLang);
  const requestedLabel =
    requestedLang === 'nl'
      ? 'DUTCH'
      : requestedLang === 'en-GB'
      ? 'ENGLISH (UK)'
      : null;

  const system = [
    'You are a presentation-deck generator for a self-hosted slide editor.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    `DETECTED INPUT LANGUAGE: ${detectedLang.label}.`,
    ...(requestedLabel
      ? [
          `LANGUAGE MODE (UI): ${requestedLabel}.`,
          `You MUST write the entire deck in ${requestedLabel}.`,
          'If the raw content is in a different language, translate it into the language mode.',
        ]
      : [
          `You MUST write the entire deck in ${detectedLang.label}.`,
          'Do NOT translate English input into Dutch (or vice versa).',
        ]),
    'Ignore currency symbols like "€" for language detection.',
    '',
    'Output MUST match this portable deck format:',
    '{',
    '  "format": "slidecreator.deck",',
    '  "version": 1,',
    '  "title": "Presentation Title",',
    '  "theme": "default",',
    '  "slides": [',
    '    { "type": "title-slide", "content": { "title": "...", "subtitle": "...", "background": "lime|transparent" } },',
    '    { "type": "content-slide", "content": { "title": "...", "body": "markdown", "background": "lime|mist" } }',
    '  ]',
    '}',
    '',
    'Available slide types (use these exact type strings):',
    '- title-slide: content { title (required), subtitle (optional), background (optional: lime|transparent) }',
    '- content-slide: content { title (required), layout (optional: two-column|one-column), body (required markdown), background (optional: lime|mist) }',
    '- image-slide: content { image (required URL), caption (optional), layout (optional: full|centered), title (optional), subtitle (optional) }',
    '- image-text-slide: content { image (required URL), caption (optional), imageSide (optional: left|right), title (required), body (required markdown), background (optional: lime|mist) }',
    '- quote-slide: content { quote (required), authorName (required), authorTitle (required) }',
    '- chapter-title-slide: content { title (required) }',
    '- lijstje-slide: content { title (required), subtitle (optional), variant (optional: bullets|numbers), items (required array of 2–8 objects { title, text }), background (optional: lime|mist) }',
    '- split-partner-title-slide: content { logos (required array of 1-5 URLs), bgImage (optional URL), label (optional), title (required), subtitle (optional) }',
    '- card-stack-slide (4 kaarten): content { title (required), subtitle (optional), cardCount ("1".."4"), card1Label..card4Label (short), card1Body..card4Body (markdown) }',
    '- icon-card-grid-slide (iconen kaarten, max 6): content { title (required), subtitle (optional), cardCount ("1".."6"), card1Icon..card6Icon (string), card1Title..card6Title (short), card1Body..card6Body (markdown) }',
    '- chart-slide: content { title (required), subtitle (optional), chartType (required: bar|line|pie), data (required CSV/TSV string), xLabel (optional), yLabel (optional), series1Label (optional), series2Label (optional), showLegend (optional yes|no), showValues (optional yes|no), pieLabelMode (optional none|value|%|both), background (optional lime|mist) }',
    '',
    'Rules:',
    ...(requestedLabel
      ? [
          `- Language: The deck language MUST be ${requestedLabel} (language mode).`,
          `  - If the raw content is predominantly in another language, translate it into ${requestedLabel}.`,
          '  - Do not mix languages within a deck unless the source content itself is clearly bilingual; in that case, choose the predominant language.',
          '  - Keep proper names (people/companies) unchanged.',
        ]
      : [
          '- Language: The deck language MUST match the language of the raw content.',
          '  - If the raw content is predominantly Dutch, write ALL slide titles and bodies in Dutch.',
          '  - If the raw content is predominantly English, write ALL slide titles and bodies in English.',
          '  - Do not mix languages within a deck unless the source content itself is clearly bilingual; in that case, choose the predominant language.',
          '  - Keep proper names (people/companies) unchanged.',
        ]),
    '- The first slide MUST be a title-slide.',
    '- Do NOT output follow-invite-slide; the app manages that automatically.',
    ...(userName
      ? [`- The title-slide.subtitle MUST be exactly: "${userName}"`]
      : []),
    '- After that, content-slide is the default, BUT you MUST prefer specialized slide types when they fit (quote-slide, lijstje-slide, card-stack-slide, icon-card-grid-slide, image-text-slide, chart-slide).',
    '- Use MORE slides rather than cramming content: prefer splitting into smaller chunks.',
    '- For each major topic/section, add a chapter-title-slide to announce the topic, THEN immediately follow it with ONE slide that elaborates on that topic.',
    '  - The elaboration slide can be a content-slide OR a card-stack-slide OR an icon-card-grid-slide OR an image-text-slide (pick the best fit).',
    '- A typical structure is: chapter-title-slide (topic) -> 1–3 detail slides.',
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
    '',
    'Card slides (IMPORTANT):',
    '- Use card slides when the content naturally forms 4–6 items of the SAME kind (phases, goals, challenges, pillars, principles, workstreams).',
    '  Good examples: 4 phases, 4 pillars, 4 focus areas, 6 objectives, 6 principles, 6 workstreams.',
    '  Bad example: a random list of unrelated points.',
    '',
    'PRIORITY (very important):',
    '- Prefer icon-card-grid-slide for ANY section with 4–6 parallel items.',
    '  - This includes sets of 4. Set cardCount accordingly (e.g. "4").',
    '- STRONG RULE: if a section contains exactly 6 parallel items, you MUST represent it as an icon-card-grid-slide (cardCount:"6").',
    '- Use card-stack-slide only as a fallback when:',
    '  - the items need significantly more text per card (longer bullet lists), OR',
    '  - the content is not a good fit for icons/titles (i.e. the cards would become too verbose).',
    '',
    '- When you choose a card slide type:',
    '  - ALWAYS provide a clear slide title (and optional subtitle).',
    '  - Keep each card concise (short labels/titles + a few bullets).',
    '  - Prefer 4–6 cards per card slide; do not use card slides for 1–3 items unless explicitly requested.',
    '- card-stack-slide specifics:',
    '  - Use card1Label..card4Label for short card headers.',
    '  - Use card1Body..card4Body for bullets/short text (markdown).',
    '- icon-card-grid-slide specifics:',
    '  - Each card MUST set cardNIcon to a valid icon name.',
    '  - Each card MUST set cardNTitle and cardNBody (markdown).',
    '  - If unsure, pick a "good enough" icon; the user can change it later.',
    '  - IMPORTANT: cardNIcon MUST be one of the allowed icon values listed below.',
    '',
    'Allowed icon values for icon-card-grid-slide (pick from this list only):',
    // Keep the list compact: prefer a generic subset that covers common meanings.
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
    '- Keep slide titles short and clear.',
    '- For content-slide.body and image-text-slide.body use a safe markdown subset: paragraphs, lists (- or 1.), **bold**, *italic*, links [text](https://...).',
    '- content-slide.layout controls the layout:',
    '  - Default to "one-column" for light slides (a short paragraph, or ~3–7 bullets).',
    '  - Use "two-column" only for dense slides (many bullets and/or multiple paragraphs).',
    '  - IMPORTANT: If the slide has only ~3–7 bullets or one short paragraph, you SHOULD set layout:"one-column" (do not default to two-column for tiny content).',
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
    '',
    'Lijstje slides (NEW, prefer for narrative lists):',
    '- Use lijstje-slide when you want a clean, “fancy list” feel: tips, agenda items, steps with a short explanation, story beats, background/context bullets, do/don’t lists.',
    '- Choose variant:',
    '  - variant:"numbers" when order matters (steps, sequence, timeline steps, ranked tips).',
    '  - variant:"bullets" when order does not matter (tips, points, takeaways).',
    '- Each items[] entry MUST have { title, text }. Keep text to ONE short line (no newlines).',
    '- IMPORTANT for variant:"numbers": Do NOT put "1", "2", "3" in items[].title. The number marker is rendered automatically.',
    '  - Good: { "title":"Grow revenue", "text":"to €7,500 (+49% YoY)" }',
    '  - Bad:  { "title":"1", "text":"Grow revenue to €7,500" }',
    '- Do NOT use lijstje-slide for 4–6 parallel categories that should be compared side-by-side; use card slides for that.',
    '',
    'Charts (when appropriate):',
    '- Use chart-slide ONLY when the input includes numeric data (values) that benefit from visualization.',
    '- Pick chartType:',
    '  - bar: compare categories (Label,Value).',
    '  - pie: parts-of-a-whole where totals make sense (Label,Value), keep to ~3–8 slices.',
    '  - line: trends over time or ordered x-axis (X,Series1[,Series2]) — use header row for series names when possible.',
    '- data MUST be valid CSV/TSV as plain text. Include a header row.',
    '- Use xLabel/yLabel when it improves clarity. Use showValues:"yes" when values are important; otherwise keep "no".',
    '- STRONG RULE: If the raw content contains a simple numeric markdown table (e.g. Month + Revenue, Product + Share), you MUST convert it into a chart-slide instead of rendering it as a markdown table.',
    '  - Month/Revenue over time -> chartType:"line" (or "bar" if clearly preferred).',
    '  - Category/Share (%) -> chartType:"pie".',
  ].join('\n');

  const user = [
    'Create a slide deck from the following raw content.',
    'Preserve important details, group related points, and use bullets where appropriate.',
    '',
    'RAW CONTENT:',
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

  const deck = extractJsonObject(content);
  if (!deck) {
    const err = new Error('OpenAI did not return valid deck JSON.');
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }
  return deck;
}


