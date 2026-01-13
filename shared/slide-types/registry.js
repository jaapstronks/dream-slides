import cardStackSlide from './types/card-stack-slide.js';
import chapterTitleSlide from './types/chapter-title-slide.js';
import contentSlide from './types/content-slide.js';
import iconCardGridSlide from './types/icon-card-grid-slide.js';
import imageSlide from './types/image-slide.js';
import imageTextSlide from './types/image-text-slide.js';
import lijstjeSlide from './types/lijstje-slide.js';
import payoffSlide from './types/payoff-slide.js';
import quoteSlide from './types/quote-slide.js';
import splitPartnerTitleSlide from './types/split-partner-title-slide.js';
import stockTeamOverviewSlide from './types/stock-team-overview-slide.js';
import teamCardsSlide from './types/team-cards-slide.js';
import logoWallSlide from './types/logo-wall-slide.js';
import titleSlide from './types/title-slide.js';
import videoSlide from './types/video-slide.js';
import pollSlide from './types/poll-slide.js';
import likertSlide from './types/likert-slide.js';
import likertSliderSlide from './types/likert-slider-slide.js';
import followInviteSlide from './types/follow-invite-slide.js';
import chartSlide from './types/chart-slide.js';
import feedbackSlide from './types/feedback-slide.js';
import tableSlide from './types/table-slide.js';
import agendaTimelineSlide from './types/agenda-timeline-slide.js';
import kpiMetricsSlide from './types/kpi-metrics-slide.js';
import textBlocksSlide from './types/text-blocks-slide.js';
import { addUiI18nKeysToSlideType } from '../ui-i18n-keys.js';
import { loadCustomSlideTypes } from './custom-loader.js';

function withGlobalA11yFields(def) {
  const d = def && typeof def === 'object' ? def : {};
  const fields = Array.isArray(d.fields) ? d.fields : [];
  const has = new Set(fields.map((f) => String(f?.key || '')));
  const extra = [];
  if (!has.has('a11yTitle')) {
    extra.push({
      key: 'a11yTitle',
      type: 'string',
      label: 'Accessibility title',
      placeholder: 'Optional',
      helpText:
        'Optional. Screen readers announce this when the slide becomes active. Prefer a short, descriptive phrase.',
      maxLength: 140,
    });
  }
  if (!has.has('a11ySummary')) {
    extra.push({
      key: 'a11ySummary',
      type: 'string',
      label: 'Accessibility summary',
      placeholder: 'Optional',
      helpText:
        'Optional extra context for screen readers (announced after the title). Keep it brief.',
      maxLength: 280,
    });
  }
  if (!extra.length) return d;
  return { ...d, fields: [...fields, ...extra] };
}

// Core slide types (always available in OSS version)
const CORE_SLIDE_TYPES = {
  'title-slide': titleSlide,
  'chapter-title-slide': chapterTitleSlide,
  'content-slide': contentSlide,
  'table-slide': tableSlide,
  'lijstje-slide': lijstjeSlide,
  'agenda-timeline-slide': agendaTimelineSlide,
  'kpi-metrics-slide': kpiMetricsSlide,
  'split-partner-title-slide': splitPartnerTitleSlide,
  'image-text-slide': imageTextSlide,
  'video-slide': videoSlide,
  'stock-team-overview-slide': stockTeamOverviewSlide,
  'team-cards-slide': teamCardsSlide,
  'logo-wall-slide': logoWallSlide,
  'card-stack-slide': cardStackSlide,
  'icon-card-grid-slide': iconCardGridSlide,
  'payoff-slide': payoffSlide,
  'quote-slide': quoteSlide,
  'image-slide': imageSlide,
  'poll-slide': pollSlide,
  'likert-slide': likertSlide,
  'likert-slider-slide': likertSliderSlide,
  'feedback-slide': feedbackSlide,
  'follow-invite-slide': followInviteSlide,
  'chart-slide': chartSlide,
  'text-blocks-slide': textBlocksSlide,
};

// Load custom slide types from /custom-slide-types/ directory
// Custom types are loaded at startup and override core types if same name
const customTypes = await loadCustomSlideTypes();

// Merge core and custom types (custom types take precedence)
const RAW_SLIDE_TYPES = {
  ...CORE_SLIDE_TYPES,
  ...customTypes,
};

export const SLIDE_TYPES = Object.fromEntries(
  Object.entries(RAW_SLIDE_TYPES).map(([type, def]) => [
    type,
    addUiI18nKeysToSlideType(type, withGlobalA11yFields(def)),
  ])
);

// Core themes included with the OSS version.
// Additional themes can be added via custom-themes/ directory.
// Note: Themes are discovered dynamically at runtime from /themes/*.json and /custom-themes/*.json
export const THEMES = [
  'dreamslides',
  // Neutral, non-branded themes for demos/sandbox instances
  'sandbox-minimal',
  'sandbox-night',
  'sandbox-mist',
];


