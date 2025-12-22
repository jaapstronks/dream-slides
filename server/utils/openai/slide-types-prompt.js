import { SLIDE_TYPES } from '../../../shared/slide-types.js';

function stableSlideTypeEntries() {
  // Preserve insertion order from shared registry (Object order is stable for string keys).
  return Object.entries(SLIDE_TYPES || {});
}

function jsonExample(v) {
  return JSON.stringify(v, null, 2);
}

const WHEN_TO_USE = {
  'title-slide': [
    'Use for the opening slide (always first in a new deck).',
    'Keep subtitle short (often speaker name).',
  ],
  'chapter-title-slide': [
    'Use to introduce a new section/topic (chapter divider).',
  ],
  'content-slide': [
    'Default “text” slide for paragraphs and bullet lists.',
    'Do NOT use it for tables; prefer table-slide (or chart-slide for numeric tables).',
  ],
  'table-slide': [
    'Use when the user prompt contains a table or asks to present tabular data.',
    'Important limitation: this slide is ONLY title + table + optional caption (no extra body text).',
    'If the table is numeric and would be clearer as a chart, prefer chart-slide instead (unless the user explicitly asks for a table).',
  ],
  'lijstje-slide': [
    'Use for “nice looking” lists: tips, agenda, do/don’t, steps with a short explanation.',
    'Use variant:"numbers" when order matters; variant:"bullets" otherwise.',
  ],
  'image-text-slide': [
    'Use when there is an obvious image to pair with key points (photo, screenshot, product, event).',
    'Keep body concise (3–6 bullets).',
  ],
  'image-slide': [
    'Use for a single strong visual (photo/screenshot) with optional caption.',
    'Image URL can be left empty if unknown; the editor can fill it later.',
  ],
  'quote-slide': [
    'Use for strong standalone quotes, interviews, punchy statements.',
    'Keep the quote short enough to fit (~1–3 sentences).',
  ],
  'card-stack-slide': [
    'Use for 1–4 “cards” when each item needs a bit more text (bullets).',
    'Prefer icon-card-grid-slide for 4–6 parallel items when icons make sense.',
  ],
  'icon-card-grid-slide': [
    'Preferred for 4–6 parallel items (pillars, phases, principles, workstreams).',
    'Set cardCount to the exact number of items (1–6).',
  ],
  'team-cards-slide': [
    'Use when the prompt contains a list of people that should be presented neatly (team, speakers, panel).',
    'Fill cardNName and cardNByline (role/function). Images can be left blank if unknown.',
  ],
  'logo-wall-slide': [
    'Use when partner organisations/sponsors/supporters are mentioned and a “logo wall” makes sense.',
    'Fill logoNName; images can be left blank if unknown.',
  ],
  'poll-slide': [
    'Use for multiple-choice audience questions (2–4 options).',
    'Great when the prompt includes a “which option” question.',
  ],
  'likert-slide': [
    'Use for survey questions with labelled scale points (2–10 labels; commonly 5).',
    'If the prompt contains multiple survey statements/questions, create multiple likert slides (one per statement).',
  ],
  'likert-slider-slide': [
    'Use for 1–10 slider questions (minLabel and maxLabel).',
    'Good for “rate from 1 to 10” style questions.',
  ],
  'feedback-slide': [
    'Use for open-ended audience feedback (“type your feedback”).',
  ],
  'chart-slide': [
    'Use when numeric data is present and a chart adds clarity (bar/line/pie).',
    'If the prompt includes a simple numeric table, prefer chart-slide instead of table-slide.',
  ],
  'video-slide': [
    'Use when the user provides a video URL/ID or explicitly asks to embed a video.',
  ],
  'split-partner-title-slide': [
    'Use only if the prompt provides actual logo URLs (logos[] is required).',
  ],
  'stock-team-overview-slide': [
    'Special: a fixed “stock” team overview (only lang). Use only if explicitly requested.',
  ],
  'payoff-slide': [
    'Use as a clean closing/brand payoff slide (optional, usually last).',
  ],
  // follow-invite-slide is intentionally excluded from catalog usage rules (app manages it).
};

function compactFieldSchema(fields) {
  const f = Array.isArray(fields) ? fields : [];
  const lines = [];
  for (const field of f) {
    if (!field || typeof field.key !== 'string') continue;
    const req = field.required ? 'required' : 'optional';
    if (field.type === 'enum') {
      const opts = Array.isArray(field.options)
        ? field.options
            .map((o) =>
              typeof o === 'string'
                ? o
                : o && typeof o === 'object' && o.value != null
                ? String(o.value)
                : null
            )
            .filter(Boolean)
        : [];
      lines.push(
        `- ${field.key}: enum (${req})${opts.length ? ` = ${opts.join('|')}` : ''}`
      );
      continue;
    }
    if (field.type === 'items') {
      const itemKeys = Array.isArray(field.itemFields)
        ? field.itemFields
            .map((x) => (x && typeof x.key === 'string' ? x.key : null))
            .filter(Boolean)
        : [];
      lines.push(
        `- ${field.key}: items[] (${req})${
          itemKeys.length ? ` objects with keys: ${itemKeys.join(', ')}` : ''
        }`
      );
      continue;
    }
    lines.push(`- ${field.key}: ${field.type || 'unknown'} (${req})`);
  }
  return lines;
}

export function buildSlideTypesPrompt({
  preferredPlaceholderImage = '/assets/images/backgrounds/backgroundpic-1.jpg',
} = {}) {
  const lines = [];

  lines.push('SLIDE TYPE CATALOG (use exact "type" strings; content must match the schemas):');
  lines.push('');

  for (const [type, def] of stableSlideTypeEntries()) {
    if (type === 'follow-invite-slide') continue; // app-managed; keep out of “use” catalog
    const label = typeof def?.label === 'string' ? def.label : '';
    lines.push(`=== ${type}${label ? ` — ${label}` : ''} ===`);

    const when = WHEN_TO_USE[type] || [];
    if (when.length) {
      lines.push('When to use:');
      for (const w of when) lines.push(`- ${w}`);
    }

    const schemaLines = compactFieldSchema(def?.fields);
    if (schemaLines.length) {
      lines.push('Content schema:');
      lines.push(...schemaLines);
    } else {
      lines.push('Content schema: (no fields)');
    }

    // Examples: some slides benefit from richer “pattern” examples than defaults.
    if (type === 'team-cards-slide') {
      lines.push('JSON example (4 people; images unknown -> empty strings):');
      lines.push(
        jsonExample({
          type: 'team-cards-slide',
          content: {
            title: 'Team',
            subtitle: 'Names & roles',
            cardCount: '4',
            card1Image: '',
            card1Name: 'Alice Example',
            card1Byline: 'Product manager',
            card2Image: '',
            card2Name: 'Bob Example',
            card2Byline: 'CTO',
            card3Image: '',
            card3Name: 'Chloë Example',
            card3Byline: 'Designer',
            card4Image: '',
            card4Name: 'Diego Example',
            card4Byline: 'Partnerships',
          },
        })
      );
      lines.push('');
      continue;
    }

    if (type === 'logo-wall-slide') {
      lines.push('JSON example (partners mentioned; images unknown -> empty strings):');
      lines.push(
        jsonExample({
          type: 'logo-wall-slide',
          content: {
            title: 'Partners',
            subtitle: '',
            logoCount: '6',
            logo1Image: '',
            logo1Name: 'Partner A',
            logo2Image: '',
            logo2Name: 'Partner B',
            logo3Image: '',
            logo3Name: 'Partner C',
            logo4Image: '',
            logo4Name: 'Partner D',
            logo5Image: '',
            logo5Name: 'Partner E',
            logo6Image: '',
            logo6Name: 'Partner F',
          },
        })
      );
      lines.push('');
      continue;
    }

    if (type === 'table-slide') {
      lines.push('JSON example (no extra text beyond title + caption):');
      lines.push(
        jsonExample({
          type: 'table-slide',
          content: {
            title: 'Comparison',
            caption: 'Source: user prompt',
            headerRow: 'on',
            colCount: '3',
            rows: [
              { c1: 'Item', c2: 'Value', c3: 'Notes' },
              { c1: 'A', c2: '10', c3: '…' },
              { c1: 'B', c2: '25', c3: '…' },
            ],
            background: 'mist',
          },
        })
      );
      lines.push('');
      continue;
    }

    if (type === 'image-text-slide') {
      lines.push('JSON example (if you do not know an image URL, use a valid placeholder URL):');
      lines.push(
        jsonExample({
          type: 'image-text-slide',
          content: {
            title: 'Key message',
            body: '- Point one\n- Point two\n- TODO: replace image',
            image: preferredPlaceholderImage,
            caption: '',
            imageSide: 'right',
            background: 'mist',
          },
        })
      );
      lines.push('');
      continue;
    }

    if (type === 'poll-slide') {
      lines.push('JSON example (2–4 options):');
      lines.push(
        jsonExample({
          type: 'poll-slide',
          content: {
            question: 'Which option fits best?',
            option1: 'Option A',
            option2: 'Option B',
            option3: 'Option C',
            option4: '',
            background: 'lime',
          },
        })
      );
      lines.push('');
      continue;
    }

    if (type === 'likert-slide') {
      lines.push('JSON example (one statement; create multiple slides for multiple statements):');
      lines.push(
        jsonExample({
          type: 'likert-slide',
          content: {
            question: 'I found this session useful.',
            option1: 'Strongly disagree',
            option2: 'Disagree',
            option3: 'Neutral',
            option4: 'Agree',
            option5: 'Strongly agree',
            option6: '',
            option7: '',
            option8: '',
            option9: '',
            option10: '',
            background: 'lime',
          },
        })
      );
      lines.push('');
      continue;
    }

    if (type === 'likert-slider-slide') {
      lines.push('JSON example (1–10 slider):');
      lines.push(
        jsonExample({
          type: 'likert-slider-slide',
          content: {
            question: 'Rate your confidence (1–10).',
            minLabel: 'Not confident',
            maxLabel: 'Very confident',
            background: 'lime',
          },
        })
      );
      lines.push('');
      continue;
    }

    // Default: show an example based on defaults (keeps prompt in sync with slide type code).
    lines.push('JSON example (based on defaults):');
    lines.push(
      jsonExample({
        type,
        content:
          def?.defaults && typeof def.defaults === 'object'
            ? def.defaults
            : {},
      })
    );
    lines.push('');
  }

  lines.push('IMPORTANT: Do NOT output "follow-invite-slide"; the app manages that automatically.');

  return lines.join('\n');
}


