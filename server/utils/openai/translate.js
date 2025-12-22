import { SLIDE_TYPES } from '../../../shared/slide-types.js';
import { getLlmConfig } from '../llm/config.js';
import { requestChatCompletionContent } from '../llm/index.js';
import { extractJsonObject } from './json.js';
import { labelForLang, normalizeLang } from './lang.js';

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
  { from, to, existingTarget = null, fillMissing = false, vendor = null } = {}
) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const { vendor: resolvedVendor, apiKey, model } = getLlmConfig({ vendor });

  const srcTitle =
    typeof presentation?.title === 'string' ? presentation.title : '';
  const srcSlides = Array.isArray(presentation?.slides)
    ? presentation.slides
    : [];
  const targetTitle =
    typeof existingTarget?.title === 'string'
      ? existingTarget.title
      : '';
  const targetSlides = Array.isArray(existingTarget?.slides)
    ? existingTarget.slides
    : [];
  const targetById = new Map(
    targetSlides
      .filter(
        (s) =>
          s && typeof s === 'object' && typeof s.id === 'string'
      )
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
          content:
            s?.content && typeof s.content === 'object'
              ? s.content
              : {},
        })),
      },
      null,
      2
    ),
    '',
    'SLIDE META (translate keys per slide id):',
    JSON.stringify(slideMeta, null, 2),
  ].join('\n');

  const content = await requestChatCompletionContent({
    vendor: resolvedVendor,
    apiKey,
    model,
    temperature: 0.1,
    responseFormat: { type: 'json_object' },
    maxTokens: 8192,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });

  const obj = extractJsonObject(content);
  if (!obj || typeof obj !== 'object') {
    const err = new Error(
      `${resolvedVendor} did not return valid translation JSON.`
    );
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }

  const llmTitle =
    typeof obj.title === 'string' ? obj.title : srcTitle;
  const outTitle =
    fillMissing && targetTitle.trim() ? targetTitle : llmTitle;
  const outSlides = Array.isArray(obj.slides) ? obj.slides : [];
  const outById = new Map(
    outSlides
      .filter(
        (s) =>
          s && typeof s === 'object' && typeof s.id === 'string'
      )
      .map((s) => [s.id, s])
  );

  // Post-process: only accept translated values for known text fields.
  const mergedSlides = srcSlides.map((src) => {
    const t = outById.get(src.id);
    const srcContent =
      src?.content && typeof src.content === 'object'
        ? src.content
        : {};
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

export async function translateShortText(text, { from, to, vendor = null } = {}) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const { vendor: resolvedVendor, apiKey, model } = getLlmConfig({ vendor });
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

  const content = await requestChatCompletionContent({
    vendor: resolvedVendor,
    apiKey,
    model,
    temperature: 0.1,
    maxTokens: 2048,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: src },
    ],
  });

  const obj = extractJsonObject(content);
  const out = typeof obj?.text === 'string' ? obj.text : '';
  return String(out || '').trim();
}

export async function translateFieldMap(fields, { from, to, vendor = null } = {}) {
  const fromLang = normalizeLang(from);
  const toLang = normalizeLang(to);
  if (!fromLang || !toLang || fromLang === toLang) {
    const err = new Error('Invalid translation language pair.');
    err.statusCode = 400;
    throw err;
  }

  const input = fields && typeof fields === 'object' ? fields : {};
  const keys = Object.keys(input).filter((k) => {
    const v = input[k];
    return typeof k === 'string' && typeof v === 'string' && v.trim();
  });
  if (!keys.length) return {};

  const { vendor: resolvedVendor, apiKey, model } = getLlmConfig({ vendor });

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

  const content = await requestChatCompletionContent({
    vendor: resolvedVendor,
    apiKey,
    model,
    temperature: 0.1,
    responseFormat: { type: 'json_object' },
    maxTokens: 4096,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });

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
  { sourcePresentation, targetPresentation, missing = [] } = {},
  { from, to, vendor = null } = {}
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

  const { vendor: resolvedVendor, apiKey, model } = getLlmConfig({ vendor });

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
          content:
            s?.content && typeof s.content === 'object'
              ? s.content
              : {},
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
          content:
            s?.content && typeof s.content === 'object'
              ? s.content
              : {},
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

  const content = await requestChatCompletionContent({
    vendor: resolvedVendor,
    apiKey,
    model,
    temperature: 0.1,
    responseFormat: { type: 'json_object' },
    maxTokens: 8192,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });

  const obj = extractJsonObject(content);
  if (!obj || typeof obj !== 'object') {
    const err = new Error(
      `${resolvedVendor} did not return valid translation JSON.`
    );
    err.statusCode = 502;
    err.details = String(content || '').slice(0, 5000);
    throw err;
  }

  const outTitle = typeof obj.title === 'string' ? obj.title : tgtTitle;
  const outSlides = Array.isArray(obj.slides) ? obj.slides : [];
  const outById = new Map(
    outSlides
      .filter(
        (s) =>
          s && typeof s === 'object' && typeof s.id === 'string'
      )
      .map((s) => [s.id, s])
  );

  const mergedSlides = tgtSlides.map((tSlide, idx) => {
    const out = outById.get(tSlide?.id) || outSlides[idx] || null;
    const tgtContent =
      tSlide?.content && typeof tSlide.content === 'object'
        ? tSlide.content
        : {};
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




