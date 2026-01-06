/**
 * File Converter
 * Converts PowerPoint and PDF files into the presentation system format.
 * Uses AI V2 (two-phase) to intelligently map content to appropriate slide types.
 */

import { parsePptx } from './pptx-parser.js';
import { parsePdf } from './pdf-parser.js';
import { generateOutline, separateSlidesForProcessing } from '../ai/generate-outline.js';
import { refineAllSlideGroups } from '../ai/refine-slides.js';
import { validateAndFixRefinedSlides } from '../ai/validate-slides.js';
import { createSessionLogger, generateSessionId } from '../ai/logging.js';
import { cryptoUuid } from '../../../shared/slide-types/helpers.js';
import { uploadImageKitBuffer, getImageKitConfigFromEnv } from '../../media/imagekit.js';

/**
 * Convert an uploaded file to a deck.
 * @param {Buffer} buffer - File contents
 * @param {object} options - Conversion options
 * @param {string} options.filename - Original filename (for type detection)
 * @param {string} options.mimeType - MIME type (optional, for type detection)
 * @param {string} options.lang - Target language ('nl' or 'en-GB')
 * @param {string} options.vendor - LLM vendor ('openai' or 'anthropic')
 * @param {boolean} options.enableLogging - Enable AI conversation logging (default: true)
 * @param {function} options.onStatusMessage - Callback for status messages during conversion
 * @param {function} options.onOutlineComplete - Callback when outline is ready (with statusMessages)
 * @returns {Promise<{deck: object|null, report: object}>}
 */
export async function convertFile(buffer, options = {}) {
  const {
    filename = '',
    mimeType = '',
    lang = 'auto', // 'auto' = detect from content, otherwise 'nl' or 'en-GB'
    vendor = null,
    enableLogging = true,
    onStatusMessage = null,
    onOutlineComplete = null,
  } = options;

  const report = {
    success: false,
    sourceFormat: null,
    slidesExtracted: 0,
    slidesConverted: 0,
    slidesWithIssues: [],
    warnings: [],
    errors: [],
    metadata: {},
    statusMessages: [],
  };

  // Detect file type
  const fileType = detectFileType(filename, mimeType);
  report.sourceFormat = fileType;

  if (!fileType) {
    report.errors.push(
      `Unsupported file type. Please upload a .pptx or .pdf file. ` +
        `(filename: ${filename}, mimeType: ${mimeType})`
    );
    return { deck: null, report };
  }

  // Parse the file
  let parseResult;
  try {
    if (fileType === 'pptx') {
      parseResult = await parsePptx(buffer);
    } else if (fileType === 'pdf') {
      parseResult = await parsePdf(buffer);
    }
  } catch (e) {
    report.errors.push(`Failed to parse file: ${e.message}`);
    return { deck: null, report };
  }

  if (!parseResult) {
    report.errors.push('File parsing returned no result.');
    return { deck: null, report };
  }

  report.warnings.push(...(parseResult.errors || []));
  report.metadata = parseResult.metadata || {};
  report.slidesExtracted = parseResult.slides?.length || 0;

  if (!parseResult.slides || parseResult.slides.length === 0) {
    report.errors.push('No slides could be extracted from the file.');
    return { deck: null, report };
  }

  // Process image-only slides: upload images and create image-slides directly
  const { imageOnlySlides, regularSlides, titleSlideCandidate } = await processImageOnlySlides(
    parseResult.slides,
    { onStatusMessage }
  );

  if (imageOnlySlides.length > 0) {
    console.log(`[File Convert] Found ${imageOnlySlides.length} image-only slide(s)`);
    if (typeof onStatusMessage === 'function') {
      onStatusMessage(`${imageOnlySlides.length} afbeelding-slide(s) direct converteren...`);
    }
  }

  if (titleSlideCandidate) {
    console.log(`[File Convert] Using first image slide as title slide`);
  }

  // Format remaining content for AI conversion
  const formattedContent = formatSlidesForAi(regularSlides, parseResult.metadata);

  // Get first slide content for title slide detection
  const firstSlideContent = parseResult.slides?.[0]?.textContent || '';

  // Calculate the starting index offset for AI slides
  // This is needed to correctly merge image-only slides (which have real source indices)
  // with AI-processed slides (which have sequential 0-based indices)
  const aiSlideIndexOffset = regularSlides.length > 0
    ? Math.min(...regularSlides.map(s => s._originalIndex ?? 0))
    : 0;

  // Use AI V2 to convert to deck format
  try {
    const deck = await convertWithAi(formattedContent, {
      lang,
      vendor,
      slideCount: regularSlides.length,
      metadata: parseResult.metadata,
      enableLogging,
      onStatusMessage,
      onOutlineComplete,
      firstSlideContent, // Pass first slide content for title detection
      imageOnlySlides, // Pass image-only slides to merge back in
      aiSlideIndexOffset, // Offset to apply to AI slide indices for correct ordering
      titleSlideCandidate, // Pre-extracted title slide from image-only first slide
    });

    // Include status messages in report
    if (deck._generationMeta?.statusMessages) {
      report.statusMessages = deck._generationMeta.statusMessages;
    }

    if (!deck || !deck.slides || deck.slides.length === 0) {
      report.errors.push('AI conversion produced no slides.');
      return { deck: null, report };
    }

    report.slidesConverted = deck.slides.length;
    report.success = true;

    // Check for significant slide count differences
    const difference = Math.abs(parseResult.slides.length - deck.slides.length);
    if (difference > parseResult.slides.length * 0.3) {
      report.warnings.push(
        `The original had ${parseResult.slides.length} slides, but ${deck.slides.length} were generated. ` +
          `Some content may have been combined or split differently.`
      );
    }

    // Check for slides that might need review
    for (let i = 0; i < deck.slides.length; i++) {
      const slide = deck.slides[i];
      if (slideNeedsReview(slide)) {
        report.slidesWithIssues.push({
          slideNumber: i + 1,
          type: slide.type,
          reason: getReviewReason(slide),
        });
      }
    }

    if (report.slidesWithIssues.length > 0) {
      report.warnings.push(
        `${report.slidesWithIssues.length} slide(s) may need manual review.`
      );
    }

    return { deck, report };
  } catch (e) {
    report.errors.push(`AI conversion failed: ${e.message}`);
    return { deck: null, report };
  }
}

/**
 * Detect file type from filename and/or MIME type
 */
function detectFileType(filename, mimeType) {
  const ext = String(filename || '')
    .toLowerCase()
    .split('.')
    .pop();

  if (
    ext === 'pptx' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    return 'pptx';
  }

  if (ext === 'pdf' || mimeType === 'application/pdf') {
    return 'pdf';
  }

  // Legacy PPT not supported
  if (ext === 'ppt' || mimeType === 'application/vnd.ms-powerpoint') {
    return null; // Not supported
  }

  return null;
}

/**
 * Process image-only slides by uploading their images to ImageKit and creating image-slide data.
 * Separates slides into image-only (handled directly) and regular (for AI processing).
 *
 * IMPORTANT RULES:
 * 1. First slide with an image is ALWAYS treated as title slide (image is illustrative background)
 *    - The image is NOT considered a content candidate for import
 *    - This is true regardless of text length - LLM determines the proper title
 * 2. Subsequent image-only slides become content slides with the image as main content
 *
 * @param {Array} slides - Parsed slides from PPTX/PDF
 * @param {object} options - Options
 * @returns {Promise<{imageOnlySlides: Array<{originalIndex: number, slideData: object}>, regularSlides: Array, titleSlideCandidate: object|null}>}
 */
async function processImageOnlySlides(slides, options = {}) {
  const { onStatusMessage } = options;
  const imageOnlySlides = [];
  const regularSlides = [];
  let titleSlideCandidate = null;

  // Check if ImageKit is configured
  const imagekitConfig = getImageKitConfigFromEnv();
  const canUploadImages = imagekitConfig.configured;

  if (!canUploadImages) {
    console.log('[File Convert] ImageKit not configured, skipping image extraction');
    // Return all slides as regular if we can't upload images
    return { imageOnlySlides: [], regularSlides: slides, titleSlideCandidate: null };
  }

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];

    if (slide.isImageOnly && slide.images?.length > 0) {
      // This is an image-only slide - upload the image and create slide data
      try {
        const image = slide.images[0]; // Use the first/main image

        if (typeof onStatusMessage === 'function') {
          onStatusMessage(`Afbeelding uploaden van slide ${slide.slideNumber}...`);
        }

        // Upload to ImageKit
        const uploadResult = await uploadImageKitBuffer({
          buffer: image.data,
          fileName: image.filename,
          mimeType: image.mimeType,
          folder: '/converted-slides',
          tags: ['pptx-import', 'auto-converted'],
        });

        console.log(`[File Convert] Uploaded image for slide ${slide.slideNumber}: ${uploadResult.url}`);

        const titleText = slide.textContent?.trim() || '';

        // RULE: First slide with an image is ALWAYS treated as the title slide.
        // The image is illustrative (for title slide background), not content.
        // This is true regardless of text length - the LLM will determine the proper title.
        if (i === 0) {
          console.log(`[File Convert] First slide with image detected - using as title slide background (illustrative)`);
          titleSlideCandidate = {
            title: titleText, // May be empty, contextual, or actual title - LLM will determine
            imageUrl: uploadResult.url,
          };
          // Don't add to imageOnlySlides - it will be handled specially as the title slide
          continue;
        }

        // Create the image-slide data
        // Default zoom behavior: no zoom steps for imported images
        // Most images in presentations are illustrative, not infographics.
        // Users can enable zoom manually for infographic images.
        // Future enhancement: Use vision AI to detect if image contains text/diagrams
        // and automatically enable zoom for those (infographics).
        imageOnlySlides.push({
          originalIndex: i, // Keep track of original position
          slideNumber: slide.slideNumber,
          slideData: {
            type: 'image-slide',
            content: {
              title: titleText, // Use any text as title (if short)
              subtitle: '',
              image: uploadResult.url,
              alt: '',
              imageRole: 'content',
              caption: '',
              layout: 'full',
              zoomSteps: '', // Empty string = disabled (user can enable for infographics)
              zoomLevel: 2,
            },
            _aiReasoning: 'Image-only slide extracted directly from source file',
          },
        });
      } catch (err) {
        console.warn(`[File Convert] Failed to upload image for slide ${slide.slideNumber}:`, err.message);
        // Fall back to regular processing if upload fails
        regularSlides.push(slide);
      }
    } else {
      // Regular slide - send to AI for processing
      regularSlides.push({
        ...slide,
        _originalIndex: i, // Track original position for merging later
      });
    }
  }

  return { imageOnlySlides, regularSlides, titleSlideCandidate };
}

/**
 * Format extracted slides into a structured text format for the AI
 */
function formatSlidesForAi(slides, metadata) {
  const parts = [];

  if (metadata?.title) {
    parts.push(`PRESENTATION TITLE: ${metadata.title}`);
  }
  if (metadata?.author) {
    parts.push(`AUTHOR: ${metadata.author}`);
  }
  if (parts.length > 0) {
    parts.push('');
  }

  parts.push('=== SLIDES ===');
  parts.push('');

  for (const slide of slides) {
    parts.push(`--- SLIDE ${slide.slideNumber} ---`);
    if (slide.textContent) {
      parts.push(slide.textContent);
    } else {
      parts.push('[No text content - possibly image-only slide]');
    }
    if (slide.notes) {
      parts.push('');
      parts.push('SPEAKER NOTES:');
      parts.push(slide.notes);
    }
    parts.push('');
  }

  return parts.join('\n');
}

/**
 * Use AI V2 (two-phase) to convert the formatted content into a deck
 */
async function convertWithAi(formattedContent, options = {}) {
  const {
    lang = 'auto', // 'auto' = detect from content, otherwise 'nl' or 'en-GB'
    vendor = null,
    slideCount = 0,
    metadata = {},
    enableLogging = true,
    onStatusMessage = null,
    onOutlineComplete = null,
    firstSlideContent = null, // Content from the first source slide
    imageOnlySlides = [], // Pre-processed image-only slides to merge back in
    aiSlideIndexOffset = 0, // Offset to apply to AI slide indices for correct source ordering
    titleSlideCandidate = null, // Pre-extracted title slide from first image-only slide
  } = options;

  const sessionId = generateSessionId();
  const logger = enableLogging ? createSessionLogger(sessionId) : null;

  console.log(`[File Convert] Starting V2 conversion, session ${sessionId}`);

  // Phase 1: Generate outline from the formatted content
  // Pass the raw title from first slide (if available) so the LLM can use it
  // to determine a better title based on context vs actual presentation topic
  const outline = await generateOutline(formattedContent, {
    userName: metadata?.author || '',
    targetLang: lang,
    vendor,
    rawFirstSlideTitle: titleSlideCandidate?.title || firstSlideContent?.split('\n')[0] || '',
    onLog: logger ? (data) => logger.logPhase1(data) : null,
  });

  console.log(`[File Convert] Phase 1 complete: ${outline.slides.length} slides outlined`);

  // Get the detected language for use in Phase 2 (if lang was 'auto')
  const detectedLang = outline.metadata?.detectedLang || 'nl';
  const effectiveLang = (lang === 'nl' || lang === 'en-GB') ? lang : (detectedLang === 'en' ? 'en-GB' : 'nl');

  // Call onOutlineComplete immediately when outline is ready
  // This allows the caller to send status messages to the client early
  if (typeof onOutlineComplete === 'function') {
    onOutlineComplete(outline);
  }

  // Notify individual status messages if callback provided
  if (typeof onStatusMessage === 'function' && outline.statusMessages?.length) {
    for (const msg of outline.statusMessages) {
      onStatusMessage(msg);
    }
  }

  // Phase 2: Separate structural vs content slides (like the wizard does)
  const { structuralSlides, contentGroups } = separateSlidesForProcessing(outline.slides);
  console.log(`[File Convert] Structural: ${structuralSlides.length}, Content groups: ${contentGroups.length}`);

  // Refine content slides with presentation context
  let refinedContentSlides = [];
  if (contentGroups.length > 0) {
    refinedContentSlides = await refineAllSlideGroups(contentGroups, {
      lang: effectiveLang, // Use detected language for status messages
      vendor,
      batchSize: 6,
      presentationContext: {
        title: outline.title,
        summary: outline.summary,
      },
      onLog: logger ? (data) => logger.logPhase2Call(data) : null,
      onStatusMessage,
    });
  }

  console.log(`[File Convert] Phase 2 complete: ${refinedContentSlides.length} content slides refined`);

  // Combine structural + content slides, sorted by original index
  const allSlides = [...structuralSlides, ...refinedContentSlides]
    .sort((a, b) => a.originalIndex - b.originalIndex);

  // Validate and fix slides
  const validatedSlides = validateAndFixRefinedSlides(allSlides);

  // Assemble the deck
  const deck = {
    format: 'slidecreator.deck',
    version: 1,
    title: outline.title || metadata?.title || 'Converted Presentation',
    theme: 'default',
    settings: {
      stepParagraphs: true, // Enable step-by-step reveal by default for converted presentations
      transitions: { preset: 'fade' }, // Fade transition by default
    },
    slides: [],
  };

  // Title slide logic:
  // 1. If we have a titleSlideCandidate (first slide was image+title), use it
  // 2. Otherwise check if the first source slide already looked like a title
  // 3. If neither, add an automatic title slide
  if (titleSlideCandidate) {
    // Use the image from the first slide as the title slide background
    // Use the LLM-generated title (based on full content analysis) rather than
    // the raw PPTX title which may be contextual (event name, date, etc.)
    deck.slides.push({
      id: cryptoUuid(),
      type: 'title-slide',
      content: {
        title: outline.title || titleSlideCandidate.title,
        subtitle: outline.subtitle || metadata?.author || '',
        background: titleSlideCandidate.imageUrl,
      },
      notes: '',
      _aiReasoning: `Title slide with image from source first slide. Original title: "${titleSlideCandidate.title}"`,
    });
  } else if (!firstSlideIsTitle(firstSlideContent, outline)) {
    // No title slide in source - add automatic one
    deck.slides.push({
      id: cryptoUuid(),
      type: 'title-slide',
      content: {
        title: outline.title || metadata?.title || 'Presentation',
        subtitle: outline.subtitle || metadata?.author || '',
        background: 'lime',
      },
      notes: '',
      _aiReasoning: 'Automatic title slide (source file did not have a clear title slide)',
    });
  }

  // Merge AI-processed slides with pre-processed image-only slides
  // Both need to be combined in the correct original order
  const allProcessedSlides = [];

  // Add AI-processed slides with their tracked indices
  // Apply the offset to convert AI indices (0-based) to source indices
  for (const refined of validatedSlides) {
    const aiIndex = refined.originalIndex ?? 0;
    allProcessedSlides.push({
      originalIndex: aiIndex + aiSlideIndexOffset,
      slide: {
        id: cryptoUuid(),
        type: refined.type,
        content: refined.content,
        notes: '',
        _aiReasoning: refined.reasoning,
      },
    });
  }

  // Add pre-processed image-only slides
  for (const imgSlide of imageOnlySlides) {
    allProcessedSlides.push({
      originalIndex: imgSlide.originalIndex,
      slide: {
        id: cryptoUuid(),
        type: imgSlide.slideData.type,
        content: imgSlide.slideData.content,
        notes: '',
        _aiReasoning: imgSlide.slideData._aiReasoning,
      },
    });
  }

  // Sort by original index and add to deck
  allProcessedSlides
    .sort((a, b) => a.originalIndex - b.originalIndex)
    .forEach(({ slide }) => deck.slides.push(slide));

  // Determine if we added a title slide (for metadata)
  const addedTitleSlide = titleSlideCandidate
    ? true // Used image+title from first slide
    : !firstSlideIsTitle(firstSlideContent, outline); // Added automatic title

  // Normalize to deck language format: 'nl' or 'en-GB'
  const deckLang = effectiveLang === 'en-GB' ? 'en-GB' : 'nl';

  // Add generation metadata
  deck._generationMeta = {
    sessionId,
    version: 'v2',
    source: 'file-convert',
    originalSlideCount: slideCount + imageOnlySlides.length,
    structuralSlides: structuralSlides.length,
    contentGroups: contentGroups.length,
    imageOnlySlides: imageOnlySlides.length,
    addedTitleSlide,
    usedTitleSlideCandidate: !!titleSlideCandidate,
    statusMessages: outline.statusMessages || [],
    detectedLang, // The language detected from the content
    effectiveLang: deckLang, // The language used for the deck (nl or en-GB)
  };

  // Store the deck language for the client
  deck.lang = deckLang;

  // Finalize logging
  if (logger) {
    logger.finalize(deck, {
      source: 'file-convert',
      originalSlideCount: slideCount,
    });
  }

  console.log(`[File Convert] Session ${sessionId} complete, ${deck.slides.length} slides`);

  return deck;
}

/**
 * Check if the first slide from the source file already looks like a title slide.
 * If so, we don't want to add a duplicate title slide.
 */
function firstSlideIsTitle(firstSlideContent, outline) {
  if (!firstSlideContent) return false;

  const text = String(firstSlideContent).trim().toLowerCase();
  const outlineTitle = String(outline.title || '').toLowerCase();
  const outlineSubtitle = String(outline.subtitle || '').toLowerCase();

  // Check 1: Very short content (just a title, maybe subtitle)
  const lines = text.split('\n').filter(l => l.trim()).length;
  if (lines <= 3) {
    // Few lines = likely a title slide
    console.log('[File Convert] First slide looks like a title (few lines)');
    return true;
  }

  // Check 2: First slide contains the detected presentation title
  if (outlineTitle && text.includes(outlineTitle)) {
    console.log('[File Convert] First slide contains presentation title');
    return true;
  }

  // Check 3: First slide content matches subtitle pattern (author name, date, etc.)
  if (outlineSubtitle && text.includes(outlineSubtitle)) {
    return true;
  }

  // Check 4: Check if first AI slide is a title-slide type
  const firstAiSlide = outline.slides?.[0];
  if (firstAiSlide?.intent === 'opening') {
    console.log('[File Convert] First AI slide has opening intent');
    return true;
  }

  return false;
}

/**
 * Check if a slide might need manual review
 */
function slideNeedsReview(slide) {
  if (!slide?.content) return true;

  const title = String(slide.content?.title || '').toLowerCase();
  const body = String(slide.content?.body || '').toLowerCase();

  // Check for TODO markers
  if (title.includes('todo') || body.includes('todo')) return true;
  if (title.includes('needs review') || body.includes('needs review')) return true;

  // Check for placeholder content
  if (title.includes('[image slide') || title.includes('[visual')) return true;

  // Check for very short content that might be incomplete
  if (
    slide.type === 'content-slide' &&
    body.length < 20 &&
    !['title-slide', 'chapter-title-slide', 'payoff-slide'].includes(slide.type)
  ) {
    return true;
  }

  return false;
}

/**
 * Get the reason why a slide needs review
 */
function getReviewReason(slide) {
  const title = String(slide.content?.title || '').toLowerCase();
  const body = String(slide.content?.body || '').toLowerCase();

  if (title.includes('[image slide') || title.includes('[visual')) {
    return 'Image-only slide needs manual content';
  }
  if (title.includes('todo') || body.includes('todo')) {
    return 'Contains TODO marker';
  }
  if (body.length < 20) {
    return 'Very short content - may be incomplete';
  }
  return 'May need review';
}

/**
 * Supported file extensions
 */
export const SUPPORTED_EXTENSIONS = ['pptx', 'pdf'];

/**
 * Supported MIME types
 */
export const SUPPORTED_MIME_TYPES = [
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/pdf',
];
