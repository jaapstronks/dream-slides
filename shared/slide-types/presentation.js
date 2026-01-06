import {
  isIsoString,
  isNonEmptyString,
  isUuid,
  pickRandom,
  TITLE_BG_PRESETS,
  cryptoUuid,
} from './helpers.js';
import { SLIDE_TYPES, THEMES } from './registry.js';

function enumOptionValues(field) {
  const opts = Array.isArray(field?.options) ? field.options : [];
  return opts
    .map((o) => {
      if (typeof o === 'string') return o;
      if (o && typeof o === 'object' && o.value != null) return String(o.value);
      return null; // Mark invalid entries as null
    })
    .filter((v) => v !== null); // Filter out null but keep empty strings
}

export function newPresentation({
  title = 'Untitled presentation',
  theme = 'default',
  lang = 'nl',
} = {}) {
  const now = new Date().toISOString();
  return {
    id: cryptoUuid(),
    title,
    // Used for public sharing (meta description) and integrations (webhooks).
    // Keep it short; UI/AI tooling can help generate this later.
    description: '',
    created: now,
    modified: now,
    theme,
    lang: lang === 'en-GB' ? 'en-GB' : 'nl',
    settings: {
      qaEnabled: true,
      // Presenter stepping ("Tekst stap voor stap"): hide/reveal fragments while presenting.
      // Default to off; user can opt in via deck settings.
      stepParagraphs: false,
      transitions: {
        // Presenter slide-to-slide transitions (polish). Default to none so edits feel stable
        // and users explicitly opt into motion.
        preset: 'none', // 'none' | 'fade' | 'slide' | 'push' | 'cube'
      },
    },
    slides: [newSlide({ type: 'title-slide' })],
  };
}

export function newSlide({ type }) {
  const def = SLIDE_TYPES[type];
  if (!def) throw new Error(`Unknown slide type: ${type}`);
  const slide = {
    id: cryptoUuid(),
    type,
    content: structuredClone(def.defaults),
    notes: '',
  };
  // CIIIC title slide uses stock backgrounds by default.
  if (type === 'ciiic-title-slide') {
    const bgImage =
      typeof slide.content.bgImage === 'string'
        ? slide.content.bgImage.trim()
        : '';
    if (!bgImage)
      slide.content.bgImage = pickRandom(TITLE_BG_PRESETS);
  }
  if (type === 'poll-slide') {
    const pollId =
      typeof slide.content.pollId === 'string'
        ? slide.content.pollId.trim()
        : '';
    if (!pollId) slide.content.pollId = cryptoUuid();
  }
  return slide;
}

export function renderSlideHtml(slide, ctx = {}) {
  const def = SLIDE_TYPES[slide?.type];
  if (!def || typeof def.renderHtml !== 'function') {
    return `
      <div class="slide">
        <div class="slide-inner">
          <div class="heading">Unknown slide type</div>
        </div>
      </div>
    `;
  }
  return def.renderHtml(slide?.content || {}, slide, ctx);
}

export function validatePresentation(pres, opts = {}) {
  const errors = [];
  // Server can override this with the runtime list of available themes.
  // Keep a safe default for client-side validation and older callers.
  const allowedThemes =
    Array.isArray(opts?.allowedThemes) && opts.allowedThemes.length
      ? opts.allowedThemes
      : THEMES;
  if (!pres || typeof pres !== 'object')
    return {
      ok: false,
      errors: ['Presentation must be an object'],
    };
  if (!isUuid(pres.id))
    errors.push('Presentation.id must be a UUID');
  if (!isNonEmptyString(pres.title))
    errors.push('Presentation.title is required');
  if (pres.description != null && typeof pres.description !== 'string')
    errors.push('Presentation.description must be a string');
  if (
    typeof pres.description === 'string' &&
    pres.description.length > 600
  )
    errors.push('Presentation.description exceeds max length (600)');
  if (!isIsoString(pres.created))
    errors.push('Presentation.created must be ISO-8601');
  if (!isIsoString(pres.modified))
    errors.push('Presentation.modified must be ISO-8601');
  if (
    pres.lang != null &&
    pres.lang !== 'nl' &&
    pres.lang !== 'en-GB'
  )
    errors.push('Presentation.lang must be "nl" or "en-GB"');
  if (pres.theme && !allowedThemes.includes(pres.theme))
    errors.push(
      `Presentation.theme must be one of: ${allowedThemes.join(
        ', '
      )}`
    );
  if (!Array.isArray(pres.slides))
    errors.push('Presentation.slides must be an array');

  for (const slide of pres.slides || []) {
    const slideErrors = validateSlide(slide);
    for (const e of slideErrors) errors.push(e);
  }

  return { ok: errors.length === 0, errors };
}

export function validateSlide(slide) {
  const errors = [];
  if (!slide || typeof slide !== 'object')
    return ['Slide must be an object'];
  if (!isUuid(slide.id))
    errors.push('Slide.id must be a UUID');
  if (
    !isNonEmptyString(slide.type) ||
    !SLIDE_TYPES[slide.type]
  )
    errors.push(
      `Slide.type must be a known slide type (got: ${JSON.stringify(
        slide?.type
      )}, slideId: ${JSON.stringify(slide?.id)})`
    );
  if (!slide.content || typeof slide.content !== 'object')
    errors.push('Slide.content must be an object');
  if (
    slide.notes != null &&
    typeof slide.notes !== 'string'
  )
    errors.push('Slide.notes must be a string');
  const def = SLIDE_TYPES[slide.type];
  if (!def) return errors;

  for (const field of def.fields) {
    const val = slide.content[field.key];
    if (field.required) {
      if (field.type === 'image') {
        if (!isNonEmptyString(val))
          errors.push(
            `Slide.content.${field.key} is required`
          );
      } else if (field.type === 'images') {
        if (
          !Array.isArray(val) ||
          val.filter((v) => isNonEmptyString(v)).length ===
            0
        )
          errors.push(
            `Slide.content.${field.key} is required`
          );
      } else if (field.type === 'items') {
        if (!Array.isArray(val) || val.length === 0)
          errors.push(
            `Slide.content.${field.key} is required`
          );
      } else if (!isNonEmptyString(val)) {
        errors.push(
          `Slide.content.${field.key} is required`
        );
      }
    }
    if (
      field.type === 'string' ||
      field.type === 'markdown'
    ) {
      // Optional text fields may be missing/null in older decks or external integrations.
      // Only enforce string type when the value is present.
      if (val != null && typeof val !== 'string')
        errors.push(
          `Slide.content.${field.key} must be a string`
        );
      if (
        field.maxLength &&
        typeof val === 'string' &&
        val.length > field.maxLength
      ) {
        errors.push(
          `Slide.content.${field.key} exceeds max length (${field.maxLength})`
        );
      }
    }
    if (field.type === 'images') {
      if (!Array.isArray(val))
        errors.push(
          `Slide.content.${field.key} must be an array`
        );
      else {
        const bad = val.filter(
          (v) => typeof v !== 'string' || !v.trim()
        );
        if (bad.length)
          errors.push(
            `Slide.content.${field.key} must be an array of non-empty strings`
          );
        if (field.maxItems && val.length > field.maxItems)
          errors.push(
            `Slide.content.${field.key} must have at most ${field.maxItems} items`
          );
      }
    }
    if (field.type === 'items') {
      if (!Array.isArray(val))
        errors.push(
          `Slide.content.${field.key} must be an array`
        );
      else {
        const minItems = Math.max(
          0,
          Number(field.minItems || 0) || 0
        );
        const maxItems = Number(field.maxItems || 0) || 0;
        if (minItems && val.length < minItems)
          errors.push(
            `Slide.content.${field.key} must have at least ${minItems} items`
          );
        if (maxItems && val.length > maxItems)
          errors.push(
            `Slide.content.${field.key} must have at most ${maxItems} items`
          );
        const itemFields = Array.isArray(field.itemFields)
          ? field.itemFields
          : [];
        for (let i = 0; i < val.length; i += 1) {
          const it = val[i];
          if (!it || typeof it !== 'object') {
            errors.push(
              `Slide.content.${field.key}[${i}] must be an object`
            );
            continue;
          }
          for (const f of itemFields) {
            if (!f || typeof f.key !== 'string') continue;
            const iv = it[f.key];
            if (f.required && !isNonEmptyString(iv))
              errors.push(
                `Slide.content.${field.key}[${i}].${f.key} is required`
              );
            if (f.type === 'string') {
              if (iv != null && typeof iv !== 'string')
                errors.push(
                  `Slide.content.${field.key}[${i}].${f.key} must be a string`
                );
              if (
                f.maxLength &&
                typeof iv === 'string' &&
                iv.length > f.maxLength
              )
                errors.push(
                  `Slide.content.${field.key}[${i}].${f.key} exceeds max length (${f.maxLength})`
                );
            }
          }
        }
      }
    }
    if (field.type === 'enum') {
      const allowed = enumOptionValues(field);
      if (val != null && !allowed.includes(val))
        errors.push(
          `Slide.content.${
            field.key
          } must be one of: ${allowed.join(', ')}`
        );
    }
  }
  return errors;
}
