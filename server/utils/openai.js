import { PHOSPHOR_ICON_NAMES } from '../../shared/phosphor-icons.js';
import { SLIDE_TYPES } from '../../shared/slide-types.js';

function detectDeckLanguage(rawContent) {
  const s = String(rawContent || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"');

  // Very small heuristic: count common stopwords.
  // Purpose: prevent accidental Dutch output for English input (e.g. due to UI language or € signs).
  const en = [
    'the',
    'and',
    'of',
    'to',
    'in',
    'for',
    'with',
    'by',
    'on',
    'as',
    'that',
    'this',
    'it',
    'from',
    'are',
    'is',
    'become',
    'known',
    'known for',
  ];
  const nl = [
    'de',
    'het',
    'een',
    'van',
    'voor',
    'met',
    'door',
    'op',
    'naar',
    'zijn',
    'worden',
    'bekend',
    'bekend om',
    'als',
    'dat',
    'dit',
  ];

  const countHits = (phrases) => {
    let c = 0;
    for (const p of phrases) {
      const re = new RegExp(
        `\\b${p.replace(/\s+/g, '\\s+')}\\b`,
        'g'
      );
      const m = s.match(re);
      if (m) c += m.length;
    }
    return c;
  };

  const enScore = countHits(en);
  const nlScore = countHits(nl);

  if (nlScore > enScore)
    return { code: 'nl', label: 'DUTCH' };
  return { code: 'en', label: 'ENGLISH' };
}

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

function truncateForPrompt(v, max = 480) {
  const s = String(v == null ? '' : v)
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 1))}…`;
}

function summarizeDeckForPrompt(
  deck,
  { maxSlides = 60 } = {}
) {
  const slides = Array.isArray(deck?.slides)
    ? deck.slides
    : [];
  const title = truncateForPrompt(deck?.title || '', 120);
  const theme = truncateForPrompt(deck?.theme || '', 60);

  const lines = [];
  lines.push(`Title: ${title || '(untitled)'}`);
  lines.push(`Theme: ${theme || '(default)'}`);
  lines.push('');
  lines.push('Slides (in order):');

  const shown = slides.slice(0, Math.max(0, maxSlides));
  for (let i = 0; i < shown.length; i += 1) {
    const s = shown[i] || {};
    const type =
      truncateForPrompt(s?.type || '', 60) ||
      '(missing type)';
    const c =
      s?.content && typeof s.content === 'object'
        ? s.content
        : {};

    const summaryBits = [];
    if (typeof c.title === 'string' && c.title.trim())
      summaryBits.push(
        `title="${truncateForPrompt(c.title, 120)}"`
      );
    if (typeof c.subtitle === 'string' && c.subtitle.trim())
      summaryBits.push(
        `subtitle="${truncateForPrompt(c.subtitle, 120)}"`
      );
    if (typeof c.quote === 'string' && c.quote.trim())
      summaryBits.push(
        `quote="${truncateForPrompt(c.quote, 180)}"`
      );
    if (typeof c.caption === 'string' && c.caption.trim())
      summaryBits.push(
        `caption="${truncateForPrompt(c.caption, 160)}"`
      );
    if (typeof c.layout === 'string' && c.layout.trim())
      summaryBits.push(
        `layout="${truncateForPrompt(c.layout, 40)}"`
      );
    if (typeof c.variant === 'string' && c.variant.trim())
      summaryBits.push(
        `variant="${truncateForPrompt(c.variant, 40)}"`
      );
    if (Array.isArray(c.items) && c.items.length)
      summaryBits.push(`items=${c.items.length}`);
    if (typeof c.chartType === 'string' && c.chartType.trim())
      summaryBits.push(
        `chartType="${truncateForPrompt(c.chartType, 20)}"`
      );
    if (typeof c.label === 'string' && c.label.trim())
      summaryBits.push(
        `label="${truncateForPrompt(c.label, 120)}"`
      );
    if (typeof c.body === 'string' && c.body.trim())
      summaryBits.push(
        `body="${truncateForPrompt(c.body, 260)}"`
      );
    if (typeof c.image === 'string' && c.image.trim())
      summaryBits.push(
        `image="${truncateForPrompt(c.image, 120)}"`
      );
    if (typeof c.bgImage === 'string' && c.bgImage.trim())
      summaryBits.push(
        `bgImage="${truncateForPrompt(c.bgImage, 120)}"`
      );

    const bitStr = summaryBits.length
      ? ` — ${summaryBits.join(' · ')}`
      : '';
    lines.push(`${i + 1}. ${type}${bitStr}`);
  }

  if (slides.length > shown.length) {
    lines.push('');
    lines.push(
      `(${
        slides.length - shown.length
      } more slides not shown)`
    );
  }

  return lines.join('\n');
}

export async function generateDeckJsonFromRawContent(
  rawContent,
  { userName = '', targetLang = null } = {}
) {
  const apiKey = requireEnv('OPENAI_API');
  const model = (
    process.env.OPENAI_MODEL || 'gpt-4o-mini'
  ).trim();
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
      ? [
          `- The title-slide.subtitle MUST be exactly: "${userName}"`,
        ]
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
        Array.isArray(PHOSPHOR_ICON_NAMES)
          ? PHOSPHOR_ICON_NAMES
          : []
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

export async function generateSlidesToAppendFromRawContent(
  rawContent,
  {
    existingDeck = null,
    preferredPlaceholderImage = '/assets/images/backgrounds/backgroundpic-1.jpg',
    targetLang = null,
  } = {}
) {
  const apiKey = requireEnv('OPENAI_API');
  const model = (
    process.env.OPENAI_MODEL || 'gpt-4o-mini'
  ).trim();

  const detectedLang = detectDeckLanguage(rawContent);
  const requestedLang = normalizeLang(targetLang);
  const requestedLabel =
    requestedLang === 'nl'
      ? 'DUTCH'
      : requestedLang === 'en-GB'
      ? 'ENGLISH (UK)'
      : null;
  const deckSummary = existingDeck
    ? summarizeDeckForPrompt(existingDeck, {
        maxSlides: 60,
      })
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
        Array.isArray(PHOSPHOR_ICON_NAMES)
          ? PHOSPHOR_ICON_NAMES
          : []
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

function normalizeLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

function labelForLang(v) {
  if (v === 'nl') return 'DUTCH';
  if (v === 'en-GB') return 'BRITISH ENGLISH';
  return 'UNKNOWN';
}

function translateKeysForSlideType(type) {
  const def = SLIDE_TYPES?.[type];
  if (!def || !Array.isArray(def.fields)) return [];
  return def.fields
    .filter((f) => f && (f.type === 'string' || f.type === 'markdown'))
    .map((f) => f.key)
    .filter((k) => typeof k === 'string' && k.trim());
}

export async function translatePresentationStrings(
  presentation,
  { from, to, existingTarget = null, fillMissing = false } = {}
) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  const srcTitle = typeof presentation?.title === 'string' ? presentation.title : '';
  const srcSlides = Array.isArray(presentation?.slides) ? presentation.slides : [];
  const targetTitle =
    typeof existingTarget?.title === 'string' ? existingTarget.title : '';
  const targetSlides = Array.isArray(existingTarget?.slides)
    ? existingTarget.slides
    : [];
  const targetById = new Map(
    targetSlides
      .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
      .map((s) => [s.id, s])
  );

  const slideMeta = srcSlides.map((s) => ({
    id: typeof s?.id === 'string' ? s.id : '',
    type: typeof s?.type === 'string' ? s.type : '',
    translateKeys: translateKeysForSlideType(s?.type),
  }));

  const system = [
    'You are a careful, professional translation engine for a slide editor.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    `SOURCE LANGUAGE: ${labelForLang(fromLang)}.`,
    `TARGET LANGUAGE: ${labelForLang(toLang)}.`,
    '',
    'CRITICAL RULES:',
    '- Keep slide count, order, ids, and types EXACTLY the same.',
    '- Do NOT change any non-text values: URLs, icon names, enums like layout/background/imageSide/cardCount, booleans, numbers.',
    '- Only translate string fields that are explicitly listed per slide in slideMeta.translateKeys and the top-level "title".',
    '- Preserve markdown structure in body fields (lists, headings, links).',
    '',
    ...(toLang === 'en-GB'
      ? [
          'When translating into English, use British English spelling and phrasing (en-GB).',
        ]
      : []),
    ...(toLang === 'nl'
      ? [
          'When translating into Dutch:',
          '- Use natural Dutch.',
          '- IMPORTANT: Titles must be in Dutch sentence case (only the first letter capitalized), e.g. "Dit is een mooie titel", not "Dit Is Een Mooie Titel".',
        ]
      : []),
    '',
    'Output format MUST be exactly:',
    '{',
    '  "title": "...",',
    '  "slides": [',
    '    { "id": "...", "type": "...", "content": { ... } },',
    '    ...',
    '  ]',
    '}',
  ].join('\n');

  const user = [
    'TRANSLATE THIS PRESENTATION JSON:',
    JSON.stringify(
      {
        title: srcTitle,
        slides: srcSlides.map((s) => ({
          id: s?.id,
          type: s?.type,
          content: s?.content && typeof s.content === 'object' ? s.content : {},
        })),
      },
      null,
      2
    ),
    '',
    'SLIDE META (translate keys per slide id):',
    JSON.stringify(slideMeta, null, 2),
  ].join('\n');

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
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
  const obj = extractJsonObject(content);
  if (!obj || typeof obj !== 'object') {
    const err = new Error('OpenAI did not return valid translation JSON.');
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }

  const llmTitle = typeof obj.title === 'string' ? obj.title : srcTitle;
  const outTitle =
    fillMissing && targetTitle.trim() ? targetTitle : llmTitle;
  const outSlides = Array.isArray(obj.slides) ? obj.slides : [];
  const outById = new Map(
    outSlides
      .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
      .map((s) => [s.id, s])
  );

  // Post-process: only accept translated values for known text fields.
  const mergedSlides = srcSlides.map((src) => {
    const t = outById.get(src.id);
    const srcContent =
      src?.content && typeof src.content === 'object' ? src.content : {};
    const nextContent = { ...srcContent };
    const keys = translateKeysForSlideType(src?.type);
    const tContent =
      t?.content && typeof t.content === 'object' ? t.content : null;
    const existing = targetById.get(src.id);
    const existingContent =
      existing?.content && typeof existing.content === 'object'
        ? existing.content
        : null;
    for (const k of keys) {
      const v = tContent?.[k];
      if (typeof v !== 'string') continue;
      if (fillMissing) {
        const cur = existingContent?.[k];
        if (typeof cur === 'string' && cur.trim()) {
          nextContent[k] = cur;
          continue;
        }
      }
      nextContent[k] = v;
    }
    return {
      ...src,
      // Ensure ids/types are unchanged
      id: src.id,
      type: src.type,
      content: nextContent,
    };
  });

  return { title: outTitle, slides: mergedSlides };
}

export async function translateShortText(
  text,
  { from, to } = {}
) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
  const src = String(text || '').trim();
  if (!src) return '';

  const system = [
    'You are a careful, professional translation engine.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    `SOURCE LANGUAGE: ${labelForLang(fromLang)}.`,
    `TARGET LANGUAGE: ${labelForLang(toLang)}.`,
    '',
    'Rules:',
    '- Preserve meaning and tone.',
    '- Keep it as one text (do not add quotes).',
    '- Do not add extra explanations.',
    ...(toLang === 'en-GB'
      ? ['- Use British English spelling (en-GB).']
      : []),
    '',
    'Output format MUST be exactly:',
    '{ "text": "..." }',
  ].join('\n');

  const user = src;

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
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
  const obj = extractJsonObject(content);
  const out = typeof obj?.text === 'string' ? obj.text : '';
  return String(out || '').trim();
}

export async function translateFieldMap(
  fields,
  { from, to } = {}
) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const input =
    fields && typeof fields === 'object' ? fields : {};
  const keys = Object.keys(input).filter((k) => {
    const v = input[k];
    return typeof k === 'string' && typeof v === 'string' && v.trim();
  });
  if (!keys.length) return {};

  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  const system = [
    'You are a careful, professional translation engine.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    `SOURCE LANGUAGE: ${labelForLang(fromLang)}.`,
    `TARGET LANGUAGE: ${labelForLang(toLang)}.`,
    '',
    'Rules:',
    '- Translate each value string.',
    '- Preserve meaning and tone.',
    '- Preserve markdown formatting if present (lists, links).',
    ...(toLang === 'en-GB'
      ? ['- Use British English spelling (en-GB).']
      : []),
    ...(toLang === 'nl'
      ? [
          '- Use natural Dutch.',
          '- IMPORTANT: For headings/titles, use Dutch sentence case where reasonable.',
        ]
      : []),
    '',
    'Output format MUST be exactly:',
    '{ "translations": { "<key>": "<translated text>", ... } }',
  ].join('\n');

  const user = JSON.stringify(
    { fields: Object.fromEntries(keys.map((k) => [k, input[k]])) },
    null,
    2
  );

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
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
  const obj = extractJsonObject(content);
  const out = obj?.translations;
  if (!out || typeof out !== 'object') return {};
  const mapped = {};
  for (const k of keys) {
    const v = out[k];
    if (typeof v === 'string') mapped[k] = String(v).trim();
  }
  return mapped;
}

export async function translatePresentationStringsFillMissing(
  {
    sourcePresentation,
    targetPresentation,
    missing = [],
  } = {},
  { from, to } = {}
) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const src = sourcePresentation || {};
  const tgt = targetPresentation || {};
  const srcTitle = typeof src?.title === 'string' ? src.title : '';
  const srcSlides = Array.isArray(src?.slides) ? src.slides : [];
  const tgtTitle = typeof tgt?.title === 'string' ? tgt.title : '';
  const tgtSlides = Array.isArray(tgt?.slides) ? tgt.slides : [];

  const apiKey = requireEnv('OPENAI_API');
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  const slideMeta = srcSlides.map((s) => ({
    id: typeof s?.id === 'string' ? s.id : '',
    type: typeof s?.type === 'string' ? s.type : '',
    translateKeys: translateKeysForSlideType(s?.type),
  }));

  const system = [
    'You are a careful, professional translation engine for a slide editor.',
    'Return ONLY valid JSON. No markdown fences, no commentary.',
    '',
    `SOURCE LANGUAGE: ${labelForLang(fromLang)}.`,
    `TARGET LANGUAGE: ${labelForLang(toLang)}.`,
    '',
    'CRITICAL RULES:',
    '- Keep slide count, order, ids, and types EXACTLY the same as the TARGET presentation.',
    '- Only fill in MISSING/EMPTY target strings for the requested fields. Do NOT overwrite any non-empty target strings.',
    '- Do NOT change any non-text values: URLs, icon names, enums like layout/background/imageSide/cardCount, booleans, numbers.',
    '- Preserve markdown structure in body fields (lists, headings, links).',
    '',
    ...(toLang === 'en-GB'
      ? [
          'When translating into English, use British English spelling and phrasing (en-GB).',
        ]
      : []),
    ...(toLang === 'nl'
      ? [
          'When translating into Dutch:',
          '- Use natural Dutch.',
          '- IMPORTANT: Any titles/headings should be Dutch sentence case (only the first letter capitalized), e.g. "Dit is een mooie titel", not "Dit Is Een Mooie Titel".',
        ]
      : []),
    '',
    'You will receive:',
    '- SOURCE presentation JSON (truth)',
    '- TARGET presentation JSON (some fields may be blank and need filling)',
    '- A list of missing fields to fill (missing[])',
    '- Slide meta indicating which keys are translatable for each slide type',
    '',
    'Output format MUST be exactly:',
    '{',
    '  "title": "...",',
    '  "slides": [',
    '    { "id": "...", "type": "...", "content": { ... } },',
    '    ...',
    '  ]',
    '}',
  ].join('\n');

  const user = [
    'SOURCE PRESENTATION JSON:',
    JSON.stringify(
      {
        title: srcTitle,
        slides: srcSlides.map((s) => ({
          id: s?.id,
          type: s?.type,
          content: s?.content && typeof s.content === 'object' ? s.content : {},
        })),
      },
      null,
      2
    ),
    '',
    'TARGET PRESENTATION JSON (fill missing fields only):',
    JSON.stringify(
      {
        title: tgtTitle,
        slides: tgtSlides.map((s) => ({
          id: s?.id,
          type: s?.type,
          content: s?.content && typeof s.content === 'object' ? s.content : {},
        })),
      },
      null,
      2
    ),
    '',
    'MISSING FIELDS (fill these only):',
    JSON.stringify(Array.isArray(missing) ? missing : [], null, 2),
    '',
    'SLIDE META (translate keys per slide id):',
    JSON.stringify(slideMeta, null, 2),
  ].join('\n');

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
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
  const obj = extractJsonObject(content);
  if (!obj || typeof obj !== 'object') {
    const err = new Error('OpenAI did not return valid translation JSON.');
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }

  const outTitle = typeof obj.title === 'string' ? obj.title : tgtTitle;
  const outSlides = Array.isArray(obj.slides) ? obj.slides : [];
  const outById = new Map(
    outSlides
      .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
      .map((s) => [s.id, s])
  );

  const mergedSlides = tgtSlides.map((tSlide, idx) => {
    const out = outById.get(tSlide?.id) || outSlides[idx] || null;
    const tgtContent =
      tSlide?.content && typeof tSlide.content === 'object' ? tSlide.content : {};
    const nextContent = { ...tgtContent };
    const keys = translateKeysForSlideType(tSlide?.type);
    const outContent =
      out?.content && typeof out.content === 'object' ? out.content : null;
    for (const k of keys) {
      const cur = nextContent[k];
      if (typeof cur === 'string' && cur.trim()) continue; // don't overwrite
      const v = outContent?.[k];
      if (typeof v === 'string') nextContent[k] = v;
    }
    return {
      ...tSlide,
      id: tSlide?.id,
      type: tSlide?.type,
      content: nextContent,
    };
  });

  return { title: outTitle, slides: mergedSlides };
}
