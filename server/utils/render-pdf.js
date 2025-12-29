import { buildSlidesPdfHtml } from './export-pdf-slides.js';
import { getPuppeteerBrowser } from './puppeteer-browser.js';

export async function renderSlidesToPdfBuffer(
  repoRoot,
  pres,
  { theme = null } = {}
) {
  const browser = await getPuppeteerBrowser({ featureName: 'PDF export' });
  const page = await browser.newPage();
  try {
    const html = await buildSlidesPdfHtml(repoRoot, pres, { theme });
    await page.setContent(html, { waitUntil: 'load' });
    try {
      await page.evaluate(() => document.fonts?.ready);
    } catch {
      // ignore
    }
    try {
      await page.emulateMediaType('print');
    } catch {
      // ignore
    }
    const buf = await page.pdf({
      printBackground: true,
      preferCSSPageSize: true,
      width: '297mm',
      height: '210mm',
      margin: {
        top: '0mm',
        right: '0mm',
        bottom: '0mm',
        left: '0mm',
      },
    });
    return buf;
  } finally {
    try {
      await page.close();
    } catch {
      // ignore
    }
  }
}











