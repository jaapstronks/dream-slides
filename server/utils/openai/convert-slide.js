import { getLlmConfig } from '../llm/config.js';
import { requestChatCompletionContent } from '../llm/index.js';
import { extractJsonObject } from './json.js';
import { cryptoUuid } from '../../../shared/slide-types/helpers.js';

const SUPPORTED_CONVERSIONS = {
  'content-slide': ['lijstje-slide', 'card-stack-slide', 'icon-card-grid-slide'],
};

function getConversionPrompt(fromType, toType, lang) {
  const isNl = lang === 'nl';

  if (fromType === 'content-slide' && toType === 'lijstje-slide') {
    return {
      system: `You are a presentation content converter. Convert a content slide to a structured list slide.
The list slide has these fields:
- title (string, max 120 chars): The slide title
- subtitle (string, optional, max 160 chars): Optional subtitle
- variant (string): Either "bullets" or "numbers"
- items (array of 2-8 objects): Each item has:
  - title (string, max 80 chars): The item headline
  - text (string, max 120 chars, single line): Brief explanation
- background (string): Either "lime" or "mist"

Rules:
- Extract key points from the body content and structure them as items
- Each item should have a clear title and brief single-line explanation
- Keep the original slide title if appropriate, or create a better one
- Choose "numbers" variant if the content implies sequence/steps, otherwise use "bullets"
- Preserve the background color if specified
- ${isNl ? 'Output in Dutch' : 'Output in English'}
- Return ONLY valid JSON, no markdown or explanation`,
      user: (slide) => `Convert this content slide to a list slide:

Title: ${slide.content?.title || ''}
Body:
${slide.content?.body || ''}
Background: ${slide.content?.background || 'lime'}

Return JSON with: { title, subtitle, variant, items: [{title, text}, ...], background }`,
    };
  }

  if (fromType === 'content-slide' && toType === 'card-stack-slide') {
    return {
      system: `You are a presentation content converter. Convert a content slide to a 4-cards slide.
The 4-cards slide has these fields:
- title (string, max 120 chars): The slide title
- subtitle (string, optional, max 200 chars): Optional subtitle
- cardCount (string): "1", "2", "3", or "4"
- For each card (1 to cardCount):
  - card{N}Label (string, max 40 chars): Short label for the card
  - card{N}Body (markdown, max 900 chars): Card content, can include bullet points

Rules:
- Group the body content into 2-4 logical sections/themes
- Each card should have a concise label (1-3 words) and detailed body
- The body can contain markdown with bullet points
- Keep the original slide title if appropriate, or create a better one
- ${isNl ? 'Output in Dutch' : 'Output in English'}
- Return ONLY valid JSON, no markdown or explanation`,
      user: (slide) => `Convert this content slide to a 4-cards slide:

Title: ${slide.content?.title || ''}
Body:
${slide.content?.body || ''}

Return JSON with: { title, subtitle, cardCount, card1Label, card1Body, card2Label, card2Body, ... }`,
    };
  }

  if (fromType === 'content-slide' && toType === 'icon-card-grid-slide') {
    return {
      system: `You are a presentation content converter. Convert a content slide to an icon cards slide.
The icon cards slide has these fields:
- title (string, max 120 chars): The slide title
- subtitle (string, optional, max 200 chars): Optional subtitle
- cardCount (string): "1" to "6"
- For each card (1 to cardCount):
  - card{N}Icon (string, max 40 chars): Phosphor icon name (e.g., "lightbulb", "target", "users", "gear", "trend-up", "shield-check", "heart", "star", "rocket", "chart-line", "handshake", "globe", "book", "puzzle-piece", "flag")
  - card{N}Title (string, max 80 chars): Card title
  - card{N}Body (markdown, max 700 chars): Card content

Common Phosphor icon names to use:
lightbulb, target, users, gear, trend-up, shield-check, heart, star, rocket, chart-line, handshake, globe, book, puzzle-piece, flag, check-circle, lightning, magnifying-glass, clock, calendar, envelope, phone, chat, bell, key, lock, eye, play, pause, camera, microphone, headphones, speaker, wifi, cloud, database, code, terminal, file, folder, clipboard, pencil, paint-brush, scissors, trash, archive, download, upload, share, link, bookmark, tag, gift, shopping-cart, credit-card, currency-dollar, bank, briefcase, building, house, map-pin, compass, car, airplane, train, bicycle, tree, sun, moon, drop, fire, snowflake, leaf

Rules:
- Group the body content into 2-6 logical sections/themes
- Choose appropriate icons that represent each section's theme
- Each card should have a clear title and body content
- Keep the original slide title if appropriate
- ${isNl ? 'Output in Dutch' : 'Output in English'}
- Return ONLY valid JSON, no markdown or explanation`,
      user: (slide) => `Convert this content slide to an icon cards slide:

Title: ${slide.content?.title || ''}
Body:
${slide.content?.body || ''}

Return JSON with: { title, subtitle, cardCount, card1Icon, card1Title, card1Body, card2Icon, card2Title, card2Body, ... }`,
    };
  }

  return null;
}

export async function convertSlideWithAi(slide, toType, { vendor = null, lang = 'nl' } = {}) {
  const fromType = slide?.type;
  if (!fromType) {
    const err = new Error('Slide must have a type');
    err.statusCode = 400;
    throw err;
  }

  const allowed = SUPPORTED_CONVERSIONS[fromType] || [];
  if (!allowed.includes(toType)) {
    const err = new Error(`AI conversion from "${fromType}" to "${toType}" is not supported`);
    err.statusCode = 400;
    throw err;
  }

  const prompt = getConversionPrompt(fromType, toType, lang);
  if (!prompt) {
    const err = new Error(`No conversion prompt available for ${fromType} -> ${toType}`);
    err.statusCode = 400;
    throw err;
  }

  const llmConfig = getLlmConfig({ vendor });
  const messages = [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user(slide) },
  ];

  const raw = await requestChatCompletionContent({
    vendor: llmConfig.vendor,
    apiKey: llmConfig.apiKey,
    model: llmConfig.model,
    temperature: 0.3,
    responseFormat: { type: 'json_object' },
    maxTokens: 4096,
    messages,
  });

  const parsed = extractJsonObject(raw);
  if (!parsed) {
    const err = new Error('Failed to parse AI response as JSON');
    err.statusCode = 500;
    throw err;
  }

  // Build the converted slide
  const converted = {
    id: slide.id || cryptoUuid(),
    type: toType,
    content: parsed,
    notes: slide.notes || '',
  };

  // Preserve accessibility fields
  if (slide.content?.a11yTitle) {
    converted.content.a11yTitle = slide.content.a11yTitle;
  }
  if (slide.content?.a11ySummary) {
    converted.content.a11ySummary = slide.content.a11ySummary;
  }

  return converted;
}
