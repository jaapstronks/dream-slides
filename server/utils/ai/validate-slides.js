/**
 * Slide Validation and Fixing
 *
 * Ensures AI-generated slides meet the minimum requirements for each slide type.
 * Fixes common issues like too few items and text exceeding max lengths.
 */

// Validation log accumulator for debugging
const validationLog = [];

/**
 * Log a validation event (can be retrieved for debugging)
 */
function logValidation(event, details) {
  const entry = {
    timestamp: new Date().toISOString(),
    event,
    ...details,
  };
  validationLog.push(entry);

  // Also console log for immediate visibility
  const level = event.includes('error') || event.includes('fail') ? 'error' :
                event.includes('warn') || event.includes('convert') || event.includes('truncate') ? 'warn' : 'log';
  console[level](`[ValidateSlide] ${event}:`, JSON.stringify(details, null, 2));
}

/**
 * Get recent validation logs (for debugging)
 */
export function getValidationLogs(limit = 50) {
  return validationLog.slice(-limit);
}

/**
 * Clear validation logs
 */
export function clearValidationLogs() {
  validationLog.length = 0;
}

// Slide types with item minimums
const SLIDE_ITEM_REQUIREMENTS = {
  'lijstje-slide': { field: 'items', min: 2, max: 8 },
  'agenda-timeline-slide': { field: 'items', min: 3, max: 10 },
  'kpi-metrics-slide': { field: 'metrics', min: 1, max: 4 },
};

// Max lengths for common fields (to avoid validation errors)
const MAX_LENGTHS = {
  title: 120,
  subtitle: 200,
  body: 2000,
  // lijstje-slide items
  'items.title': 80,
  'items.text': 120,
  // card-stack-slide
  cardLabel: 40,
  cardBody: 800,
  // text-blocks-slide
  blockTitle: 80,
  blockBody: 200,
  // timeline items
  'items.time': 60,
  // quote
  quote: 280,
  authorName: 80,
  authorTitle: 120,
  // misc
  tagline: 120,
  caption: 200,
};

/**
 * Truncate a string to max length, adding ellipsis if needed
 */
function truncate(str, maxLen, fieldName = 'unknown') {
  if (typeof str !== 'string') return str;
  if (str.length <= maxLen) return str;
  const truncated = str.slice(0, maxLen - 3) + '...';
  logValidation('truncate-field', {
    field: fieldName,
    originalLength: str.length,
    maxLength: maxLen,
    preview: str.slice(0, 50) + (str.length > 50 ? '...' : ''),
  });
  return truncated;
}

/**
 * Truncate all text fields in content to their max lengths
 */
function truncateContentFields(type, content) {
  if (!content || typeof content !== 'object') return content;

  const fixed = { ...content };

  // Common fields
  if (fixed.title) fixed.title = truncate(fixed.title, MAX_LENGTHS.title, 'title');
  if (fixed.subtitle) fixed.subtitle = truncate(fixed.subtitle, MAX_LENGTHS.subtitle, 'subtitle');
  if (fixed.body) fixed.body = truncate(fixed.body, MAX_LENGTHS.body, 'body');
  if (fixed.tagline) fixed.tagline = truncate(fixed.tagline, MAX_LENGTHS.tagline, 'tagline');
  if (fixed.caption) fixed.caption = truncate(fixed.caption, MAX_LENGTHS.caption, 'caption');
  if (fixed.quote) fixed.quote = truncate(fixed.quote, MAX_LENGTHS.quote, 'quote');
  if (fixed.authorName) fixed.authorName = truncate(fixed.authorName, MAX_LENGTHS.authorName, 'authorName');
  if (fixed.authorTitle) fixed.authorTitle = truncate(fixed.authorTitle, MAX_LENGTHS.authorTitle, 'authorTitle');

  // Array items (lijstje, timeline, metrics)
  if (Array.isArray(fixed.items)) {
    fixed.items = fixed.items.map((item, idx) => {
      if (!item || typeof item !== 'object') return item;
      return {
        ...item,
        title: item.title ? truncate(item.title, MAX_LENGTHS['items.title'], `items[${idx}].title`) : item.title,
        text: item.text ? truncate(item.text, MAX_LENGTHS['items.text'], `items[${idx}].text`) : item.text,
        time: item.time ? truncate(item.time, MAX_LENGTHS['items.time'], `items[${idx}].time`) : item.time,
      };
    });
  }

  if (Array.isArray(fixed.metrics)) {
    fixed.metrics = fixed.metrics.map((m, idx) => {
      if (!m || typeof m !== 'object') return m;
      return {
        ...m,
        label: m.label ? truncate(m.label, 60, `metrics[${idx}].label`) : m.label,
        value: m.value ? truncate(String(m.value), 30, `metrics[${idx}].value`) : m.value,
        unit: m.unit ? truncate(m.unit, 12, `metrics[${idx}].unit`) : m.unit,
        delta: m.delta ? truncate(m.delta, 24, `metrics[${idx}].delta`) : m.delta,
        note: m.note ? truncate(m.note, 80, `metrics[${idx}].note`) : m.note,
      };
    });
  }

  // Table rows (table-slide)
  if (Array.isArray(fixed.rows)) {
    fixed.rows = fixed.rows.map((row, rowIdx) => {
      if (!row || typeof row !== 'object') return row;
      const fixedRow = {};
      for (const [key, value] of Object.entries(row)) {
        if (typeof value === 'string') {
          // Table cells should be reasonably short (max 200 chars)
          fixedRow[key] = truncate(value, 200, `rows[${rowIdx}].${key}`);
        } else {
          fixedRow[key] = value;
        }
      }
      return fixedRow;
    });
  }

  // Card fields (card-stack, icon-card-grid, team-cards)
  for (let i = 1; i <= 6; i++) {
    const labelKey = `card${i}Label`;
    const bodyKey = `card${i}Body`;
    const titleKey = `card${i}Title`;
    const nameKey = `card${i}Name`;
    const bylineKey = `card${i}Byline`;

    if (fixed[labelKey]) fixed[labelKey] = truncate(fixed[labelKey], MAX_LENGTHS.cardLabel, labelKey);
    if (fixed[bodyKey]) fixed[bodyKey] = truncate(fixed[bodyKey], MAX_LENGTHS.cardBody, bodyKey);
    if (fixed[titleKey]) fixed[titleKey] = truncate(fixed[titleKey], MAX_LENGTHS.title, titleKey);
    if (fixed[nameKey]) fixed[nameKey] = truncate(fixed[nameKey], 80, nameKey);
    if (fixed[bylineKey]) fixed[bylineKey] = truncate(fixed[bylineKey], 120, bylineKey);
  }

  // Text-blocks row fields
  for (let row = 1; row <= 3; row++) {
    for (let block = 1; block <= 6; block++) {
      const titleKey = `row${row}Block${block}Title`;
      const bodyKey = `row${row}Block${block}Body`;
      if (fixed[titleKey]) fixed[titleKey] = truncate(fixed[titleKey], MAX_LENGTHS.blockTitle, titleKey);
      if (fixed[bodyKey]) fixed[bodyKey] = truncate(fixed[bodyKey], MAX_LENGTHS.blockBody, bodyKey);
    }
    const rowTitleKey = `row${row}Title`;
    if (fixed[rowTitleKey]) fixed[rowTitleKey] = truncate(fixed[rowTitleKey], MAX_LENGTHS.title, rowTitleKey);
  }

  return fixed;
}

/**
 * Fix table-slide content if AI returned wrong schema
 * Converts TSV string or other formats to proper rows array
 */
function fixTableSlideContent(content) {
  if (!content) return content;

  // If rows already exists and is valid, just ensure proper structure
  if (Array.isArray(content.rows) && content.rows.length > 0) {
    // Validate row structure
    const firstRow = content.rows[0];
    if (firstRow && typeof firstRow === 'object' && 'c1' in firstRow) {
      return content; // Already valid
    }
    // Try to convert if rows are arrays instead of objects
    if (Array.isArray(firstRow)) {
      logValidation('convert-table-rows', {
        reason: 'rows are arrays instead of {c1, c2...} objects',
        rowCount: content.rows.length,
      });
      const fixedRows = content.rows.map(row => {
        if (!Array.isArray(row)) return row;
        const obj = {};
        row.forEach((cell, idx) => {
          obj[`c${idx + 1}`] = String(cell);
        });
        return obj;
      });
      return { ...content, rows: fixedRows, colCount: String(firstRow.length) };
    }
  }

  // Check if AI returned a 'table' field as TSV string instead of 'rows' array
  if (typeof content.table === 'string' && content.table.includes('\t')) {
    logValidation('convert-table-tsv', {
      reason: 'AI returned table as TSV string instead of rows array',
      preview: content.table.slice(0, 100),
    });

    const lines = content.table.split('\n').filter(l => l.trim());
    if (lines.length > 0) {
      const rows = [];
      let colCount = 0;

      for (const line of lines) {
        const cells = line.split('\t');
        colCount = Math.max(colCount, cells.length);
        const row = {};
        cells.forEach((cell, idx) => {
          row[`c${idx + 1}`] = cell.trim();
        });
        rows.push(row);
      }

      // Remove the erroneous 'table' field and add proper 'rows'
      const { table: _, ...rest } = content;
      return {
        ...rest,
        rows,
        colCount: String(colCount),
        headerRow: content.headerRow || 'on',
      };
    }
  }

  // Check for 'data' field (sometimes AI confuses with chart-slide)
  if (typeof content.data === 'string' && content.data.includes('\t') && !content.chartType) {
    logValidation('convert-table-from-data', {
      reason: 'AI returned table data in chart-slide format',
      preview: content.data.slice(0, 100),
    });

    const lines = content.data.split('\n').filter(l => l.trim());
    if (lines.length > 0) {
      const rows = [];
      let colCount = 0;

      for (const line of lines) {
        const cells = line.split('\t');
        colCount = Math.max(colCount, cells.length);
        const row = {};
        cells.forEach((cell, idx) => {
          row[`c${idx + 1}`] = cell.trim();
        });
        rows.push(row);
      }

      const { data: _, ...rest } = content;
      return {
        ...rest,
        rows,
        colCount: String(colCount),
        headerRow: content.headerRow || 'on',
      };
    }
  }

  return content;
}

/**
 * Fix lijstje-slide layout based on item count
 * Auto-switch to two-column when 5+ items to prevent overflow
 */
function fixLijstjeSlideLayout(content) {
  if (!content) return content;

  const items = content.items;
  if (!Array.isArray(items)) return content;

  // If 5 or more items and not already two-column, switch to two-column
  if (items.length >= 5 && content.layout !== 'two-column') {
    logValidation('auto-layout-switch', {
      slideType: 'lijstje-slide',
      itemCount: items.length,
      from: content.layout || 'one-column',
      to: 'two-column',
      reason: '5+ items require two-column layout to fit',
    });
    return { ...content, layout: 'two-column' };
  }

  return content;
}

/**
 * Validate and fix a refined slide to meet minimum requirements
 *
 * @param {Object} slide - The refined slide
 * @returns {Object} Fixed slide
 */
function validateAndFixSlide(slide) {
  const type = slide?.type;
  let content = slide?.content || {};

  // Special handling for table-slide schema issues
  if (type === 'table-slide') {
    content = fixTableSlideContent(content);
  }

  // Auto-fix lijstje-slide layout based on item count
  if (type === 'lijstje-slide') {
    content = fixLijstjeSlideLayout(content);
  }

  // First, truncate all text fields to their max lengths
  const truncatedContent = truncateContentFields(type, content);
  const fixedSlide = { ...slide, content: truncatedContent };

  const req = SLIDE_ITEM_REQUIREMENTS[type];
  if (!req) return fixedSlide;

  let arr = truncatedContent[req.field];

  // If field doesn't exist or isn't an array, it will fail validation anyway
  if (!Array.isArray(arr)) {
    logValidation('warn-missing-array', {
      slideType: type,
      field: req.field,
      originalIndex: slide.originalIndex,
      received: typeof truncatedContent[req.field],
    });
    return fixedSlide;
  }

  // Check if we have too many items - truncate to max
  if (req.max && arr.length > req.max) {
    const originalCount = arr.length;
    logValidation('truncate-items', {
      slideType: type,
      field: req.field,
      from: originalCount,
      to: req.max,
      originalIndex: slide.originalIndex,
    });
    arr = arr.slice(0, req.max);
    fixedSlide.content = {
      ...truncatedContent,
      [req.field]: arr,
    };
    fixedSlide.reasoning = (fixedSlide.reasoning || '') + ` [Truncated from ${originalCount} to ${req.max} items]`;
  }

  // Check if we have enough items
  if (arr.length < req.min) {
    logValidation('warn-insufficient-items', {
      slideType: type,
      field: req.field,
      itemCount: arr.length,
      minRequired: req.min,
      originalIndex: slide.originalIndex,
    });

    // Option 1: Convert to content-slide if there's only 1 item or 0 items
    if (arr.length <= 1 && type === 'lijstje-slide') {
      logValidation('convert-slide-type', {
        from: type,
        to: 'content-slide',
        reason: 'insufficient items (<=1)',
        originalIndex: slide.originalIndex,
        title: truncatedContent.title,
      });
      return {
        ...fixedSlide,
        type: 'content-slide',
        content: {
          title: truncatedContent.title || 'Content',
          body: buildBodyFromItems(arr, truncatedContent),
          layout: 'one-column',
          background: truncatedContent.background || 'lime',
        },
        reasoning: (fixedSlide.reasoning || '') + ' [Converted from lijstje-slide due to insufficient items]',
      };
    }

    // Option 2: For timeline slides with < 3 items, use card-stack or content
    if (arr.length < 3 && type === 'agenda-timeline-slide') {
      logValidation('convert-slide-type', {
        from: type,
        to: 'content-slide',
        reason: 'insufficient items (<3)',
        originalIndex: slide.originalIndex,
        title: truncatedContent.title,
      });
      return {
        ...fixedSlide,
        type: 'content-slide',
        content: {
          title: truncatedContent.title || 'Timeline',
          body: buildBodyFromTimelineItems(arr),
          layout: 'one-column',
          background: truncatedContent.background || 'lime',
        },
        reasoning: (fixedSlide.reasoning || '') + ' [Converted from agenda-timeline-slide due to insufficient items]',
      };
    }

    // Option 3: Duplicate items to meet minimum (last resort)
    if (arr.length > 0 && arr.length < req.min) {
      logValidation('pad-items', {
        slideType: type,
        from: arr.length,
        to: req.min,
        originalIndex: slide.originalIndex,
      });
      const paddedArr = [...arr];
      while (paddedArr.length < req.min) {
        // Clone the last item with a modified title
        const lastItem = { ...paddedArr[paddedArr.length - 1] };
        if (lastItem.title) {
          lastItem.title = `${lastItem.title} (${paddedArr.length + 1})`;
        }
        paddedArr.push(lastItem);
      }
      return {
        ...fixedSlide,
        content: {
          ...truncatedContent,
          [req.field]: paddedArr,
        },
        reasoning: (fixedSlide.reasoning || '') + ' [Items padded to meet minimum]',
      };
    }
  }

  return fixedSlide;
}

/**
 * Build markdown body from lijstje items
 */
function buildBodyFromItems(items, content) {
  if (!items || items.length === 0) {
    return content.subtitle || 'No content available.';
  }

  const lines = [];
  if (content.subtitle) {
    lines.push(content.subtitle);
    lines.push('');
  }

  for (const item of items) {
    if (item.title && item.text) {
      lines.push(`**${item.title}**: ${item.text}`);
    } else if (item.title) {
      lines.push(`- ${item.title}`);
    } else if (item.text) {
      lines.push(`- ${item.text}`);
    }
  }

  return lines.join('\n');
}

/**
 * Build markdown body from timeline items
 */
function buildBodyFromTimelineItems(items) {
  if (!items || items.length === 0) {
    return 'No timeline items.';
  }

  const lines = [];
  for (const item of items) {
    const parts = [];
    if (item.time) parts.push(`**${item.time}**:`);
    if (item.title) parts.push(item.title);
    if (item.text) parts.push(`- ${item.text}`);
    lines.push(parts.join(' '));
  }

  return lines.join('\n\n');
}

/**
 * Validate and fix all refined slides
 *
 * @param {Array} refinedSlides - Array of refined slides from Phase 2
 * @returns {Array} Fixed slides
 */
export function validateAndFixRefinedSlides(refinedSlides) {
  if (!Array.isArray(refinedSlides)) return [];

  return refinedSlides.map(slide => validateAndFixSlide(slide));
}

/**
 * Pre-check if a slide type is appropriate given the content
 * Used to guide Phase 2 decisions
 *
 * @param {string} type - Proposed slide type
 * @param {Object} content - Proposed content
 * @returns {boolean} True if valid
 */
export function isSlideTypeValid(type, content) {
  const req = SLIDE_ITEM_REQUIREMENTS[type];
  if (!req) return true;

  const arr = content?.[req.field];
  if (!Array.isArray(arr)) return false;

  return arr.length >= req.min;
}
