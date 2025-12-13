import { renderSlideHtml } from '../../shared/slide-types.js';

export function renderSlideElement(slide) {
  const wrap = document.createElement('div');
  wrap.innerHTML = renderSlideHtml(slide).trim();
  const el = wrap.firstElementChild;
  if (!el) throw new Error('renderSlideHtml returned empty markup');
  return el;
}


