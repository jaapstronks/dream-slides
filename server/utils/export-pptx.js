import { renderSlideToPngBuffer } from './render-png.js';

function safeScale(n) {
  const s = Number(n) || 2;
  return Math.max(1, Math.min(3, s));
}

export async function buildPptxBuffer(
  repoRoot,
  pres,
  { scale = 2, theme = null } = {}
) {
  let pptxgen;
  try {
    // ESM/CJS interop: pptxgenjs exports a default class in most setups.
    pptxgen = await import('pptxgenjs');
  } catch {
    const err = new Error(
      'PPTX export requires pptxgenjs. Install it with: npm i pptxgenjs'
    );
    err.code = 'PPTXGEN_MISSING';
    throw err;
  }

  const PptxGen =
    pptxgen?.default || pptxgen?.PptxGenJS || pptxgen;
  const pptx = new PptxGen();
  // 16:9 widescreen (PowerPoint default)
  pptx.layout = 'LAYOUT_WIDE';

  // PPTXGenJS wide layout is ~13.333 x 7.5 inches
  const SLIDE_W_IN = 13.333;
  const SLIDE_H_IN = 7.5;

  pptx.author = 'Slide Deck Builder';
  pptx.company = '';
  pptx.subject = String(pres?.title || 'Presentation');
  pptx.title = String(pres?.title || 'Presentation');

  const slides = Array.isArray(pres?.slides) ? pres.slides : [];
  const s = safeScale(scale);

  for (const slide of slides) {
    const pngBuf = await renderSlideToPngBuffer(
      repoRoot,
      slide,
      { scale: s, theme }
    );

    const pptxSlide = pptx.addSlide();
    pptxSlide.addImage({
      data: `data:image/png;base64,${pngBuf.toString('base64')}`,
      x: 0,
      y: 0,
      w: SLIDE_W_IN,
      h: SLIDE_H_IN,
    });
  }

  const out = await pptx.write('nodebuffer');
  return out;
}






