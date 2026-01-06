/**
 * PDF Parser
 * Extracts text content from PDF files, attempting to identify slide boundaries.
 */

/**
 * Extract text content from a PDF, grouped by page.
 * Each page is treated as a potential slide.
 * @param {Buffer} buffer - The PDF file contents
 * @returns {Promise<{slides: Array<{slideNumber: number, textContent: string}>, metadata: object, errors: string[]}>}
 */
export async function parsePdf(buffer) {
  const errors = [];
  const slides = [];
  let metadata = {};

  let pdfParse = null;
  try {
    const mod = await import('pdf-parse');
    pdfParse = mod?.default || mod;
  } catch (e) {
    return {
      slides: [],
      metadata: {},
      errors: ['PDF parsing library not available. Please install pdf-parse.'],
    };
  }

  try {
    // Parse the PDF with page-by-page rendering
    const options = {
      // Custom page render to get per-page text
      pagerender: async function (pageData) {
        const textContent = await pageData.getTextContent();
        const strings = textContent.items.map((item) => item.str);
        return strings.join(' ');
      },
    };

    const data = await pdfParse(buffer, options);

    // Extract metadata
    if (data.info) {
      if (data.info.Title) metadata.title = data.info.Title;
      if (data.info.Author) metadata.author = data.info.Author;
      if (data.info.Subject) metadata.subject = data.info.Subject;
    }

    // pdf-parse doesn't give us per-page content directly with pagerender,
    // so we need to split by page breaks or use the numpages info
    const numPages = data.numpages || 1;

    if (numPages === 1) {
      // Single page PDF - treat entire content as one slide
      slides.push({
        slideNumber: 1,
        textContent: cleanPdfText(data.text || ''),
      });
    } else {
      // Multi-page PDF - we need to re-parse to get per-page content
      // pdf-parse doesn't have great per-page support, so we'll use the
      // raw PDF.js API if available, or fall back to splitting by form feed
      const perPageSlides = await extractPagesFromPdf(buffer, numPages);
      if (perPageSlides.length > 0) {
        slides.push(...perPageSlides);
      } else {
        // Fallback: split by form feed or treat as single slide
        const rawText = data.text || '';
        const pages = rawText.split(/\f/); // Form feed character

        if (pages.length > 1) {
          for (let i = 0; i < pages.length; i++) {
            const content = cleanPdfText(pages[i]);
            if (content.trim()) {
              slides.push({
                slideNumber: i + 1,
                textContent: content,
              });
            }
          }
        } else {
          // Can't split, use heuristics
          const heuristicSlides = splitByHeuristics(rawText, numPages);
          slides.push(...heuristicSlides);
        }
      }
    }
  } catch (e) {
    errors.push(`Error parsing PDF: ${e.message}`);
  }

  // If no slides were extracted, report an error
  if (slides.length === 0 && errors.length === 0) {
    errors.push('Could not extract any text from the PDF. It may be image-based or protected.');
  }

  return { slides, metadata, errors };
}

/**
 * Try to extract per-page content using the underlying PDF.js
 */
async function extractPagesFromPdf(buffer, numPages) {
  const slides = [];

  try {
    // pdf-parse uses pdfjs-dist internally, try to access it
    const pdfjs = await import('pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js').catch(() => null);
    if (!pdfjs) return [];

    const loadingTask = pdfjs.getDocument({ data: buffer });
    const doc = await loadingTask.promise;

    for (let i = 1; i <= numPages; i++) {
      try {
        const page = await doc.getPage(i);
        const textContent = await page.getTextContent();
        const text = textContent.items
          .map((item) => item.str)
          .join(' ');

        slides.push({
          slideNumber: i,
          textContent: cleanPdfText(text),
        });
      } catch (e) {
        // Skip problematic pages
        slides.push({
          slideNumber: i,
          textContent: '',
        });
      }
    }
  } catch {
    // Fall back to simpler approach
    return [];
  }

  return slides;
}

/**
 * Split text into slides using heuristics when proper page detection isn't possible.
 * This is a fallback for PDFs that don't have proper page markers.
 */
function splitByHeuristics(text, estimatedPages) {
  const slides = [];
  const cleanedText = cleanPdfText(text);

  if (!cleanedText.trim()) {
    return slides;
  }

  // Try to find natural breaks (empty lines, headers, etc.)
  const paragraphs = cleanedText.split(/\n{2,}/);

  if (paragraphs.length <= estimatedPages) {
    // Few paragraphs - each could be a slide
    for (let i = 0; i < paragraphs.length; i++) {
      if (paragraphs[i].trim()) {
        slides.push({
          slideNumber: i + 1,
          textContent: paragraphs[i].trim(),
        });
      }
    }
  } else {
    // Many paragraphs - group them
    const paragraphsPerSlide = Math.ceil(paragraphs.length / estimatedPages);
    for (let i = 0; i < estimatedPages; i++) {
      const start = i * paragraphsPerSlide;
      const end = Math.min(start + paragraphsPerSlide, paragraphs.length);
      const slideContent = paragraphs.slice(start, end).join('\n\n').trim();
      if (slideContent) {
        slides.push({
          slideNumber: i + 1,
          textContent: slideContent,
        });
      }
    }
  }

  return slides;
}

/**
 * Clean up PDF text artifacts
 */
function cleanPdfText(text) {
  return String(text || '')
    // Normalize whitespace
    .replace(/[ \t]+/g, ' ')
    // Remove excessive newlines but keep paragraph breaks
    .replace(/\n{3,}/g, '\n\n')
    // Clean up spacing around newlines
    .replace(/ +\n/g, '\n')
    .replace(/\n +/g, '\n')
    .trim();
}
