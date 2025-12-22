import { PHOSPHOR_ICON_NAMES } from '../../../shared/phosphor-icons.js';
import { getLlmConfig } from '../llm/config.js';
import { requestChatCompletionContent } from '../llm/index.js';
import { extractJsonObject } from './json.js';
import { detectDeckLanguage, normalizeLang } from './lang.js';
import { summarizeDeckForPrompt } from './prompt.js';
import { buildSlideTypesPrompt } from './slide-types-prompt.js';

export async function generateSlidesToAppendFromRawContent(
  rawContent,
  {
    existingDeck = null,
    preferredPlaceholderImage = '/assets/images/backgrounds/backgroundpic-1.jpg',
    targetLang = null,
    vendor = null,
  } = {}
) {
  const { vendor: resolvedVendor, apiKey, model } = getLlmConfig({ vendor });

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
    buildSlideTypesPrompt({ preferredPlaceholderImage }),
    '',
    'Rules:',
    '- Prefer specialized slide types when they fit (agenda-timeline-slide, table-slide, team-cards-slide, logo-wall-slide, poll-slide, likert-slide, likert-slider-slide, quote-slide, lijstje-slide, card-stack-slide, icon-card-grid-slide, image-text-slide, chart-slide, video-slide, feedback-slide).',
    '',
    'HARD RULES (avoid falling back to content-slide):',
    '- Audience questions with multiple options -> poll-slide (NOT content-slide).',
    '- Agree/disagree or scale statements -> likert-slide (NOT content-slide).',
    '- 1–10 rating questions -> likert-slider-slide (NOT content-slide).',
    '- Open-ended “type your feedback” prompts -> feedback-slide (NOT content-slide).',
    '- Lists of people (Name — role) -> team-cards-slide (NOT content-slide).',
    '- Lists of partner organisations -> logo-wall-slide when it reads like a “partner landscape”.',
    '- Numeric datasets (CSV/TSV) -> chart-slide (NOT table-slide, NOT content-slide).',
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
    '  - Prefer OMITTING the "layout" field for simple slides; it will default to one-column.',
    '  - Do NOT put tables in content-slide.body. Use table-slide (or chart-slide for numeric tables) instead.',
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
    'Roadmap / timeline slides (IMPORTANT):',
    '- If the user describes a timeline, phased roadmap, evolution/history, or future development plan with multiple phases, you SHOULD use agenda-timeline-slide.',
    '- agenda-timeline-slide is NOT for meeting agendas; meeting agendas should be lijstje-slide (or content-slide bullets).',
    '',
    'Charts (when appropriate):',
    '- Use chart-slide ONLY when the request includes numeric data that benefits from visualization.',
    '- bar: compare categories. pie: parts-of-a-whole (3–8 slices). line: trends over time / ordered x.',
    '- data MUST be valid CSV/TSV as plain text with a header row.',
    '- STRONG RULE: If the request includes a simple numeric table, you MUST convert it into a chart-slide instead of rendering a table (unless the user explicitly asks to keep it as a table).',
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
    vendor: resolvedVendor,
    apiKey,
    model,
    temperature: 0.2,
    responseFormat: { type: 'json_object' },
    maxTokens: 8192,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });

  const obj = extractJsonObject(content);
  const slides = obj?.slides;
  if (!Array.isArray(slides)) {
    const err = new Error(
      `${resolvedVendor} did not return a valid { slides: [...] } JSON object.`
    );
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }
  return slides;
}


