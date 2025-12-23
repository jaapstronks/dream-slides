// Small, shared helpers for the editor view.
import { newId } from '../../lib/id.js';

// Scroll locking for overlay modals (ref-counted; safe for nested modals).
let sbScrollLockCount = 0;
let sbPrevHtmlOverflow = '';
let sbPrevBodyOverflow = '';
export function lockDocumentScroll() {
  if (sbScrollLockCount === 0) {
    sbPrevHtmlOverflow =
      document.documentElement.style.overflow;
    sbPrevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  sbScrollLockCount += 1;
  let unlocked = false;
  return () => {
    if (unlocked) return;
    unlocked = true;
    sbScrollLockCount = Math.max(0, sbScrollLockCount - 1);
    if (sbScrollLockCount === 0) {
      document.documentElement.style.overflow =
        sbPrevHtmlOverflow;
      document.body.style.overflow = sbPrevBodyOverflow;
    }
  };
}

export const TITLE_BG_PRESETS = [
  '/assets/images/backgrounds/backgroundpic-1.jpg',
  '/assets/images/backgrounds/backgroundpic-2.jpeg',
  '/assets/images/backgrounds/backgroundpic-3.jpeg',
  '/assets/images/backgrounds/backgroundpic-4.jpeg',
  '/assets/images/backgrounds/backgroundpic-5.jpeg',
  '/assets/images/backgrounds/backgroundpic-6.jpeg',
];

export function slideLabel(slide, slideTypes) {
  const def = slideTypes?.[slide.type];
  if (slide.type === 'title-slide')
    return (
      slide.content.title || def?.label || 'Titel slide'
    );
  if (slide.type === 'chapter-title-slide')
    return (
      slide.content.title || def?.label || 'Sectie-titel'
    );
  if (slide.type === 'content-slide')
    return (
      slide.content.title || def?.label || 'Content slide'
    );
  if (slide.type === 'chart-slide')
    return slide.content.title || def?.label || 'Chart';
  if (slide.type === 'lijstje-slide')
    return slide.content.title || def?.label || 'Lijstje';
  if (slide.type === 'image-text-slide')
    return (
      slide.content.title ||
      def?.label ||
      'Image + text (split)'
    );
  if (slide.type === 'quote-slide')
    return (
      slide.content.quote || def?.label || 'Quote slide'
    );
  if (slide.type === 'poll-slide')
    return slide.content.question || def?.label || 'Poll';
  if (slide.type === 'image-slide')
    return (
      slide.content.caption ||
      def?.label ||
      'Afbeelding slide'
    );
  const title = String(slide?.content?.title || '').trim();
  if (title) return title;
  return def?.label || slide.type;
}

export function oneLine(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(s, max = 64) {
  const t = oneLine(s);
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1))}…`;
}

export function slidePrimaryLabel(slide, slideTypes) {
  const def = slideTypes?.[slide.type];
  if (slide?.type === 'quote-slide')
    return truncate(
      slide?.content?.quote || def?.label || 'Quote',
      52
    );
  if (slide?.type === 'poll-slide')
    return truncate(
      slide?.content?.question || def?.label || 'Poll',
      52
    );
  if (slide?.type === 'image-slide') {
    const caption = String(
      slide?.content?.caption || ''
    ).trim();
    if (caption) return truncate(caption, 52);
    const title = String(
      slide?.content?.title || ''
    ).trim();
    if (title) return truncate(title, 52);
    return def?.label || 'Afbeelding slide';
  }
  const title = String(slide?.content?.title || '').trim();
  if (title) return truncate(title, 52);
  if (slide?.type === 'title-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Ttiel',
      52
    );
  if (slide?.type === 'chapter-title-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Sectie',
      52
    );
  if (slide?.type === 'content-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Content',
      52
    );
  if (slide?.type === 'lijstje-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Lijstje',
      52
    );
  if (slide?.type === 'image-text-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Img + tekst',
      52
    );
  return truncate(slideLabel(slide, slideTypes), 52);
}

export function deepClone(v) {
  return typeof structuredClone === 'function'
    ? structuredClone(v)
    : JSON.parse(JSON.stringify(v));
}

export function makeNewSlide(type, slideTypes, { lang } = {}) {
  const def = slideTypes?.[type];
  if (!def) throw new Error(`Unknown slide type: ${type}`);
  const id = newId();
  const l = lang === 'nl' || lang === 'en-GB' ? lang : null;
  const langDefaults =
    l &&
    def?.defaultsByLang &&
    typeof def.defaultsByLang === 'object' &&
    def.defaultsByLang?.[l] &&
    typeof def.defaultsByLang[l] === 'object'
      ? def.defaultsByLang[l]
      : null;
  const slide = {
    id,
    type,
    content: deepClone(langDefaults || def.defaults || {}),
    notes: '',
  };
  if (type === 'poll-slide') {
    const pollId =
      typeof slide.content?.pollId === 'string'
        ? slide.content.pollId.trim()
        : '';
    if (!pollId) {
      slide.content.pollId = newId();
    }
  }
  return slide;
}
