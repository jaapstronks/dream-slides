/**
 * Phase 2: Slide Refinement
 *
 * Takes rough slides from Phase 1 and converts them to specific slide types
 * with fully structured content.
 *
 * Key features:
 * - Processes slides in groups (1-4 slides per call) for consistency
 * - Has full knowledge of slide type catalog
 * - Includes reasoning/deliberation in output for debugging
 * - Considers adjacent slide context to avoid repetition
 */

import { getLlmConfig } from '../llm/config.js';
import { requestChatCompletionContent, LlmError } from '../llm/index.js';
import { extractJsonObject } from '../openai/json.js';
import { buildPhase2CatalogPrompt, SLIDE_TYPE_CATALOG } from './slide-type-catalog.js';

/**
 * Build the system prompt for Phase 2 refinement
 */
function buildPhase2SystemPrompt({ lang, adjacentContext, presentationContext }) {
  const langLabel = lang === 'nl' ? 'DUTCH' : 'ENGLISH';
  const catalogPrompt = buildPhase2CatalogPrompt();

  let contextSection = '';
  if (presentationContext?.title) {
    contextSection = `
═══════════════════════════════════════════════════════════════════════════════
PRESENTATION CONTEXT
═══════════════════════════════════════════════════════════════════════════════

Title: ${presentationContext.title}
${presentationContext.summary ? `Summary: ${presentationContext.summary}` : ''}

You are creating slides for this presentation. Keep content consistent with the theme.
`;
  }

  return `You are a slide type selector and content formatter.

YOUR JOB:
1. Choose the BEST slide type for each rough slide based on its content
2. Structure the content using the EXACT schema shown in the catalog (no mixing!)
3. Provide brief reasoning for debugging

OUTPUT LANGUAGE: ${langLabel}
Write all titles and content in ${langLabel}.
${contextSection}
═══════════════════════════════════════════════════════════════════════════════
CRITICAL RULES
═══════════════════════════════════════════════════════════════════════════════

1. ALL SLIDES HERE ARE intent:"content" - choose the best content slide type

2. USE EXACT SCHEMAS:
   - Each slide type has a specific content structure
   - Do NOT add fields that don't belong
   - Copy the structure from the examples exactly

3. PREFER SPECIALIZED SLIDES:
   - content-slide is your LAST RESORT
   - Look for structure in the content (lists, comparisons, timelines)
   - 4+ items with titles → lijstje-slide or icon-card-grid-slide
   - Cause/effect pairs → text-blocks-slide
   - Timeline/roadmap → agenda-timeline-slide

4. MAX LENGTHS (will be truncated if exceeded):
   - title: 120 chars
   - lijstje item title: 80 chars, item text: 120 chars
   - card labels: 40 chars
   - Keep content concise!

${adjacentContext ? `ADJACENT CONTEXT (avoid repetition):\n${adjacentContext}\n` : ''}

${catalogPrompt}

═══════════════════════════════════════════════════════════════════════════════
OUTPUT FORMAT
═══════════════════════════════════════════════════════════════════════════════

Return ONLY valid JSON:
{
  "slides": [
    {
      "originalIndex": <the exact index shown in the input>,
      "type": "<slide-type-name>",
      "content": { <exact schema for this type> },
      "reasoning": "Why this type was chosen"
    }
  ]
}

CONTENT TIPS:
- lijstje-slide items: minimum 2, each needs {title, text} - title max 80 chars!
- agenda-timeline-slide items: minimum 3, each needs {time, title, text}
- icon-card-grid: use cardCount + card1Icon/card1Title/card1Body etc.
- card-stack-slide: cardNLabel max 40 chars!
- text-blocks-slide: blockNTitle max 80 chars, blockNBody max 200 chars

REMINDER: All slide content (titles, body text, etc.) MUST be written in ${langLabel}.`;
}

/**
 * Build the user prompt for Phase 2
 */
function buildPhase2UserPrompt({ slides, groupId }) {
  const lines = [
    `Refine ${slides.length === 1 ? 'this slide' : `these ${slides.length} slides`} into structured slide types.`,
    '',
  ];

  if (slides.length > 1) {
    lines.push(`GROUP ID: ${groupId}`);
    lines.push('These slides should have consistent styling where appropriate.');
    lines.push('');
  }

  // Use position (1-based for clarity) AND original index
  for (let pos = 0; pos < slides.length; pos++) {
    const slide = slides[pos];
    lines.push(`--- SLIDE #${pos + 1} (originalIndex: ${slide.index}) ---`);
    lines.push(`Intent: ${slide.intent}`);
    lines.push(`Hints: ${slide.hints.length ? slide.hints.join(', ') : 'none'}`);
    lines.push('Content:');
    lines.push(slide.roughContent);
    lines.push('');
  }

  lines.push('IMPORTANT: For each slide in your response, set "originalIndex" to the exact number shown above (e.g., originalIndex: ' + slides[0].index + ' for the first slide).');

  return lines.join('\n');
}

/**
 * Map intent to allowed slide types
 */
function getAllowedTypesForIntent(intent) {
  switch (intent) {
    case 'opening':
      return ['title-slide'];
    case 'chapter':
      return ['chapter-title-slide'];
    case 'quote':
      return ['quote-slide'];
    case 'closing':
      return ['payoff-slide', 'content-slide'];
    case 'content':
    default:
      // All Phase 2 slide types
      return Object.entries(SLIDE_TYPE_CATALOG)
        .filter(([, def]) => !def.resolveInPhase1)
        .map(([type]) => type);
  }
}

/**
 * Build context string about adjacent slides
 */
function buildAdjacentContext(slideGroup, allGroups, groupIndex) {
  const lines = [];

  // Previous group's slide types
  if (groupIndex > 0) {
    const prevGroup = allGroups[groupIndex - 1];
    if (prevGroup?.resolvedTypes?.length) {
      lines.push(`Previous slides: ${prevGroup.resolvedTypes.join(', ')}`);
    }
  }

  // Next group's hints (if known)
  if (groupIndex < allGroups.length - 1) {
    const nextGroup = allGroups[groupIndex + 1];
    if (nextGroup?.slides?.[0]?.hints?.length) {
      lines.push(`Next slide hints: ${nextGroup.slides[0].hints.slice(0, 3).join(', ')}`);
    }
  }

  return lines.length ? lines.join('\n') : '';
}

/**
 * Normalize and validate refined slide output
 */
function normalizeRefinedSlide(slide, originalSlide) {
  const allowedTypes = getAllowedTypesForIntent(originalSlide.intent);
  let type = String(slide?.type || 'content-slide').trim();
  const content = slide?.content || {};

  // Validate type is allowed for this intent
  if (!allowedTypes.includes(type)) {
    console.warn(`[Phase2] Type "${type}" not allowed for intent "${originalSlide.intent}", using fallback`, {
      originalIndex: originalSlide.index,
      requestedType: type,
      intent: originalSlide.intent,
      allowedTypes,
      fallbackTo: allowedTypes[0] || 'content-slide',
    });
    type = allowedTypes[0] || 'content-slide';
  }

  // Validate content structure matches the type
  const structureIssues = validateSlideContentStructure(type, content, originalSlide.index);
  if (structureIssues.length > 0) {
    console.warn(`[Phase2] Content structure issues for ${type}:`, {
      originalIndex: originalSlide.index,
      issues: structureIssues,
      contentKeys: Object.keys(content),
    });
  }

  return {
    originalIndex: originalSlide.index,
    type,
    content,
    reasoning: String(slide?.reasoning || 'No reasoning provided').trim(),
  };
}

/**
 * Validate that slide content has the expected structure for its type
 */
function validateSlideContentStructure(type, content, originalIndex) {
  const issues = [];

  // Type-specific validation
  switch (type) {
    case 'lijstje-slide':
      if (!Array.isArray(content.items)) {
        issues.push('Missing items array');
      } else if (content.items.length < 2) {
        issues.push(`items array has ${content.items.length} items, need at least 2`);
      } else {
        content.items.forEach((item, i) => {
          if (!item?.title) issues.push(`items[${i}] missing title`);
          if (!item?.text) issues.push(`items[${i}] missing text`);
        });
      }
      break;

    case 'agenda-timeline-slide':
      if (!Array.isArray(content.items)) {
        issues.push('Missing items array');
      } else if (content.items.length < 3) {
        issues.push(`items array has ${content.items.length} items, need at least 3`);
      }
      break;

    case 'icon-card-grid-slide':
      if (!content.cardCount) {
        issues.push('Missing cardCount');
      } else {
        const count = parseInt(content.cardCount, 10);
        for (let i = 1; i <= count; i++) {
          if (!content[`card${i}Title`]) issues.push(`Missing card${i}Title`);
          if (!content[`card${i}Body`]) issues.push(`Missing card${i}Body`);
        }
      }
      break;

    case 'card-stack-slide':
      if (!content.cardCount) {
        issues.push('Missing cardCount');
      } else {
        const count = parseInt(content.cardCount, 10);
        for (let i = 1; i <= count; i++) {
          if (!content[`card${i}Label`]) issues.push(`Missing card${i}Label`);
          if (!content[`card${i}Body`]) issues.push(`Missing card${i}Body`);
        }
      }
      break;

    case 'text-blocks-slide':
      if (!content.row1Count) {
        issues.push('Missing row1Count');
      } else {
        const row1Count = parseInt(content.row1Count, 10);
        for (let i = 1; i <= row1Count; i++) {
          if (!content[`row1Block${i}Title`]) issues.push(`Missing row1Block${i}Title`);
        }
      }
      if (content.row2Enabled === 'yes' && !content.row2Count) {
        issues.push('row2Enabled but missing row2Count');
      }
      break;

    case 'kpi-metrics-slide':
      if (!Array.isArray(content.metrics)) {
        issues.push('Missing metrics array');
      } else if (content.metrics.length < 1) {
        issues.push('metrics array is empty');
      } else {
        content.metrics.forEach((m, i) => {
          if (!m?.value) issues.push(`metrics[${i}] missing value`);
          if (!m?.label) issues.push(`metrics[${i}] missing label`);
        });
      }
      break;

    case 'quote-slide':
      if (!content.quote) issues.push('Missing quote');
      if (!content.authorName) issues.push('Missing authorName');
      // Check for fields that shouldn't be there
      if (content.image) issues.push('Unexpected image field (quote-slide has no image)');
      if (content.body) issues.push('Unexpected body field (quote-slide has no body)');
      if (content.items) issues.push('Unexpected items field (quote-slide has no items)');
      break;

    case 'team-cards-slide':
      if (!content.cardCount) {
        issues.push('Missing cardCount');
      } else {
        const count = parseInt(content.cardCount, 10);
        for (let i = 1; i <= count; i++) {
          if (!content[`card${i}Name`]) issues.push(`Missing card${i}Name`);
        }
      }
      break;
  }

  return issues;
}

/**
 * Create a fallback slide when refinement fails
 */
function createFallbackSlide(originalSlide) {
  const intent = originalSlide.intent;

  if (intent === 'opening') {
    const lines = originalSlide.roughContent.split('\n').filter(l => l.trim());
    return {
      originalIndex: originalSlide.index,
      type: 'title-slide',
      content: {
        title: lines[0] || 'Presentation',
        subtitle: lines[1] || '',
        background: 'lime',
      },
      reasoning: 'Fallback: Phase 2 failed, created basic title slide',
    };
  }

  if (intent === 'chapter') {
    const lines = originalSlide.roughContent.split('\n').filter(l => l.trim());
    return {
      originalIndex: originalSlide.index,
      type: 'chapter-title-slide',
      content: {
        title: lines[0] || 'Section',
        subtitle: lines[1] || '',
      },
      reasoning: 'Fallback: Phase 2 failed, created basic chapter slide',
    };
  }

  if (intent === 'quote') {
    const content = originalSlide.roughContent;
    // Try to extract quote and author
    const quoteMatch = content.match(/"([^"]+)"/);
    const quote = quoteMatch ? quoteMatch[1] : content.slice(0, 260);

    return {
      originalIndex: originalSlide.index,
      type: 'quote-slide',
      content: {
        quote: quote.trim(),
        authorName: 'Unknown',
        authorTitle: '',
      },
      reasoning: 'Fallback: Phase 2 failed, created basic quote slide',
    };
  }

  if (intent === 'closing') {
    return {
      originalIndex: originalSlide.index,
      type: 'payoff-slide',
      content: {
        tagline: originalSlide.roughContent.slice(0, 120).trim() || 'Thank you',
      },
      reasoning: 'Fallback: Phase 2 failed, created basic closing slide',
    };
  }

  // Default: content slide
  return {
    originalIndex: originalSlide.index,
    type: 'content-slide',
    content: {
      title: 'Slide',
      body: originalSlide.roughContent,
      layout: 'one-column',
      background: 'lime',
    },
    reasoning: 'Fallback: Phase 2 failed, created basic content slide',
  };
}

/**
 * Refine a group of slides
 *
 * @param {Object} slideGroup - Group of slides to refine
 * @param {Object} options
 * @param {string} options.lang - Output language ('nl' or 'en-GB')
 * @param {string} options.vendor - LLM vendor override
 * @param {string} options.adjacentContext - Context about adjacent slides
 * @param {Object} options.presentationContext - Title and summary of presentation
 * @param {Function} options.onLog - Callback to log the conversation
 * @returns {Promise<Array>} Refined slides
 */
export async function refineSlideGroup(slideGroup, {
  lang = 'en',
  vendor = null,
  adjacentContext = '',
  presentationContext = null,
  onLog = null,
} = {}) {
  const startTime = Date.now();
  const { vendor: resolvedVendor, apiKey, model } = getLlmConfig({ vendor });
  const { slides, groupId } = slideGroup;

  const systemPrompt = buildPhase2SystemPrompt({
    lang,
    adjacentContext,
    presentationContext,
  });

  const userPrompt = buildPhase2UserPrompt({
    slides,
    groupId,
  });

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  let rawResponse;
  let parsed;
  let retryCount = 0;
  const maxRetries = 1;

  while (retryCount <= maxRetries) {
    try {
      rawResponse = await requestChatCompletionContent({
        vendor: resolvedVendor,
        apiKey,
        model,
        temperature: 0.3,
        responseFormat: { type: 'json_object' },
        maxTokens: 8192,
        messages,
      });

      parsed = extractJsonObject(rawResponse);

      if (parsed?.slides && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
        break;
      }

      throw new Error('Invalid response structure');
    } catch (err) {
      retryCount++;
      if (retryCount > maxRetries) {
        console.error(`[Phase2] Failed after ${maxRetries + 1} attempts for group ${groupId}:`, err.message);

        // Return fallback slides
        const fallbackSlides = slides.map(s => createFallbackSlide(s));

        if (typeof onLog === 'function') {
          onLog({
            input: { slides, groupId },
            messages,
            output: { slides: fallbackSlides, error: err.message },
            rawResponse: String(rawResponse || '').slice(0, 5000),
            metadata: {
              vendor: resolvedVendor,
              model,
              durationMs: Date.now() - startTime,
              retries: retryCount,
              fallback: true,
            },
          });
        }

        return fallbackSlides;
      }

      console.warn(`[Phase2] Retry ${retryCount} for group ${groupId}`);
    }
  }

  // Normalize the output with robust index matching
  const refinedSlides = [];
  const slidesMap = new Map(slides.map(s => [s.index, s]));
  const usedOriginalIndexes = new Set();

  // First pass: match by originalIndex
  for (let pos = 0; pos < parsed.slides.length; pos++) {
    const refined = parsed.slides[pos];
    const idx = refined?.originalIndex;
    let originalSlide = slidesMap.get(idx);

    // If exact match not found, try position-based fallback
    if (!originalSlide && pos < slides.length) {
      originalSlide = slides[pos];
      console.warn(`[Phase2] Index ${idx} not found, using position-based fallback (actual index: ${originalSlide.index})`);
    }

    if (!originalSlide) {
      console.warn(`[Phase2] No original slide found for index ${idx}, position ${pos}`);
      continue;
    }

    // Skip if we already processed this original slide
    if (usedOriginalIndexes.has(originalSlide.index)) {
      console.warn(`[Phase2] Duplicate refined slide for index ${originalSlide.index}, skipping`);
      continue;
    }

    usedOriginalIndexes.add(originalSlide.index);
    refinedSlides.push(normalizeRefinedSlide(refined, originalSlide));
  }

  // Add any missing slides as fallbacks
  for (const original of slides) {
    if (!usedOriginalIndexes.has(original.index)) {
      console.warn(`[Phase2] Missing refined slide for index ${original.index}, using fallback`);
      refinedSlides.push(createFallbackSlide(original));
    }
  }

  // Sort by original index
  refinedSlides.sort((a, b) => a.originalIndex - b.originalIndex);

  // Log the conversation
  if (typeof onLog === 'function') {
    onLog({
      input: { slides, groupId },
      messages,
      output: { slides: refinedSlides },
      rawResponse,
      metadata: {
        vendor: resolvedVendor,
        model,
        durationMs: Date.now() - startTime,
        retries: retryCount,
        slideCount: refinedSlides.length,
      },
    });
  }

  return refinedSlides;
}

// Status messages to cycle through during Phase 2 refinement
const PHASE2_STATUS_MESSAGES_EN = [
  'Analyzing slide structure...',
  'Selecting best slide types...',
  'Formatting content...',
  'Applying layout templates...',
  'Optimizing text for readability...',
  'Structuring data visualizations...',
  'Refining slide composition...',
];

const PHASE2_STATUS_MESSAGES_NL = [
  'Slide-structuur analyseren...',
  'Beste slide types selecteren...',
  'Inhoud opmaken...',
  'Layout templates toepassen...',
  'Tekst optimaliseren voor leesbaarheid...',
  'Datavisualisaties structureren...',
  'Slide-compositie verfijnen...',
];

function getPhase2StatusMessages(lang) {
  return lang === 'nl' ? PHASE2_STATUS_MESSAGES_NL : PHASE2_STATUS_MESSAGES_EN;
}

/**
 * Refine all slide groups in parallel batches
 *
 * @param {Array} groups - Array of slide groups from groupSlidesForPhase2()
 * @param {Object} options
 * @param {string} options.lang
 * @param {string} options.vendor
 * @param {Function} options.onLog
 * @param {number} options.batchSize - Max parallel calls (default 6)
 * @param {Object} options.presentationContext - Title and summary of presentation
 * @param {Function} options.onStatusMessage - Callback for status messages
 * @returns {Promise<Array>} All refined slides in order
 */
export async function refineAllSlideGroups(groups, {
  lang = 'en',
  vendor = null,
  onLog = null,
  batchSize = 6,
  presentationContext = null,
  onStatusMessage = null,
} = {}) {
  const allRefinedSlides = [];
  let statusMessageIndex = 0;
  let statusInterval = null;
  const statusMessages = getPhase2StatusMessages(lang);

  // Send periodic status messages during processing
  if (typeof onStatusMessage === 'function' && groups.length > 0) {
    onStatusMessage(statusMessages[0]);
    statusMessageIndex = 1;

    // Send a new status message every 3 seconds
    statusInterval = setInterval(() => {
      if (statusMessageIndex < statusMessages.length) {
        onStatusMessage(statusMessages[statusMessageIndex]);
        statusMessageIndex++;
      } else {
        // Cycle back through messages if still processing
        statusMessageIndex = 0;
        onStatusMessage(statusMessages[statusMessageIndex]);
        statusMessageIndex++;
      }
    }, 3000);
  }

  try {
    // Process in batches
    for (let i = 0; i < groups.length; i += batchSize) {
      const batch = groups.slice(i, i + batchSize);

      const batchPromises = batch.map((group, batchIndex) => {
        const groupIndex = i + batchIndex;
        const adjacentContext = buildAdjacentContext(group, groups, groupIndex);

        return refineSlideGroup(group, {
          lang,
          vendor,
          adjacentContext,
          presentationContext,
          onLog,
        }).then(refinedSlides => {
          // Track resolved types for adjacent context
          group.resolvedTypes = refinedSlides.map(s => s.type);
          return refinedSlides;
        });
      });

      const batchResults = await Promise.all(batchPromises);

      for (const slides of batchResults) {
        allRefinedSlides.push(...slides);
      }
    }
  } finally {
    // Clear the status interval when done
    if (statusInterval) {
      clearInterval(statusInterval);
    }
  }

  // Sort all slides by original index
  allRefinedSlides.sort((a, b) => a.originalIndex - b.originalIndex);

  return allRefinedSlides;
}
