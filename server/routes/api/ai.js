import {
  createPresentation,
  updatePresentation,
} from '../../storage/presentations.js';
import { badRequest, json, serveJson } from '../../utils/http.js';
import {
  deckToPresentationParts,
  presentationToDeck,
} from '../../../shared/slide-types.js';
import {
  generateDeckJsonFromRawContent,
  generateSlidesToAppendFromRawContent,
  convertSlideWithAi,
} from '../../utils/ai.js';
import { generateDeckV2, generateOutlineOnly, generateSessionId, createSessionLogger } from '../../utils/ai/index.js';
import { generateOutline, separateSlidesForProcessing } from '../../utils/ai/generate-outline.js';
import { refineAllSlideGroups } from '../../utils/ai/refine-slides.js';
import { validateAndFixRefinedSlides } from '../../utils/ai/validate-slides.js';
import { getLlmStatus } from '../../utils/llm/config.js';
import { getDisplayNameForUser } from '../../utils/user-name.js';
import { sandboxDefaultThemeId, sandboxEnabled } from '../../config/sandbox.js';

export async function handleAi({ repoRoot, req, res, url, authedUser }) {
  // LLM vendor discovery for UI configuration.
  if (url.pathname === '/api/ai/vendors' && req.method === 'GET') {
    serveJson(res, 200, getLlmStatus());
    return true;
  }

  // AI Wizard: generate a deck from raw input and create a new presentation.
  if (url.pathname === '/api/ai/wizard' && req.method === 'POST') {
    const body = await json(req);
    const raw = typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim()) return badRequest(res, 'Expected { raw: "..." }');
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const lang =
      body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : null;
    const themeFromRequest =
      typeof body?.theme === 'string' && body.theme.trim()
        ? body.theme.trim()
        : null;
    const settingsFromRequest =
      body?.settings && typeof body.settings === 'object' ? body.settings : null;
    const notionSourcePageId =
      typeof body?.notionSourcePageId === 'string' ? body.notionSourcePageId.trim() : null;

    const userName = getDisplayNameForUser(authedUser);
    const deck = await generateDeckJsonFromRawContent(raw, {
      userName,
      targetLang: lang,
      vendor,
    });
    const parts = deckToPresentationParts(deck);

    const created = await createPresentation(repoRoot, {
      title: parts.title,
      // Theme is chosen by the user at creation time; do not let the model/environment decide.
      theme:
        themeFromRequest ||
        (sandboxEnabled() ? sandboxDefaultThemeId() : parts.theme),
      ownerEmail: authedUser?.email || null,
      lang: lang || undefined,
      ...(settingsFromRequest ? { settings: settingsFromRequest } : {}),
      ...(notionSourcePageId ? { notionSourcePageId } : {}),
    });
    const updated = await updatePresentation(repoRoot, created.id, {
      ...created,
      title: parts.title,
      slides: parts.slides,
    });
    serveJson(res, 201, updated);
    return true;
  }

  // AI Wizard V2: Two-phase deck generation with better slide type selection.
  // This endpoint uses the new two-phase approach for testing/comparison.
  if (url.pathname === '/api/ai/wizard-v2' && req.method === 'POST') {
    const body = await json(req);
    const raw = typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim()) return badRequest(res, 'Expected { raw: "..." }');
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const lang =
      body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : null;
    const themeFromRequest =
      typeof body?.theme === 'string' && body.theme.trim()
        ? body.theme.trim()
        : null;
    const settingsFromRequest =
      body?.settings && typeof body.settings === 'object' ? body.settings : null;
    const enableLogging = body?.enableLogging !== false; // Default true

    const userName = getDisplayNameForUser(authedUser);

    try {
      const deck = await generateDeckV2(raw, {
        userName,
        targetLang: lang,
        vendor,
        theme: themeFromRequest || (sandboxEnabled() ? sandboxDefaultThemeId() : 'default'),
        enableLogging,
      });

      const parts = deckToPresentationParts(deck);

      const created = await createPresentation(repoRoot, {
        title: parts.title,
        theme:
          themeFromRequest ||
          (sandboxEnabled() ? sandboxDefaultThemeId() : parts.theme),
        ownerEmail: authedUser?.email || null,
        lang: lang || undefined,
        ...(settingsFromRequest ? { settings: settingsFromRequest } : {}),
      });

      const updated = await updatePresentation(repoRoot, created.id, {
        ...created,
        title: parts.title,
        slides: parts.slides,
      });

      // Include generation metadata for debugging
      serveJson(res, 201, {
        ...updated,
        _generationMeta: deck._generationMeta,
      });
    } catch (e) {
      console.error('[AI Wizard V2] Error:', e);
      const statusCode = e?.statusCode || 500;
      serveJson(res, statusCode, {
        error: e?.message || 'Deck generation failed',
        details: e?.rawResponse?.slice(0, 1000),
      });
    }
    return true;
  }

  // AI Wizard V2 Preview: Get outline only (for debugging/preview).
  if (url.pathname === '/api/ai/wizard-v2/outline' && req.method === 'POST') {
    const body = await json(req);
    const raw = typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim()) return badRequest(res, 'Expected { raw: "..." }');
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const lang =
      body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : null;

    const userName = getDisplayNameForUser(authedUser);

    try {
      const outline = await generateOutlineOnly(raw, {
        userName,
        targetLang: lang,
        vendor,
      });
      serveJson(res, 200, outline);
    } catch (e) {
      console.error('[AI Outline] Error:', e);
      const statusCode = e?.statusCode || 500;
      serveJson(res, statusCode, {
        error: e?.message || 'Outline generation failed',
      });
    }
    return true;
  }

  // AI Wizard V2 Streaming: Server-Sent Events for progress + final result.
  // Returns status messages during generation, then the final presentation.
  if (url.pathname === '/api/ai/wizard-v2/stream' && req.method === 'POST') {
    const body = await json(req);
    const raw = typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim()) return badRequest(res, 'Expected { raw: "..." }');
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const lang =
      body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : null;
    const themeFromRequest =
      typeof body?.theme === 'string' && body.theme.trim()
        ? body.theme.trim()
        : null;
    const settingsFromRequest =
      body?.settings && typeof body.settings === 'object' ? body.settings : null;
    const notionSourcePageId =
      typeof body?.notionSourcePageId === 'string' ? body.notionSourcePageId.trim() : null;
    const enableLogging = body?.enableLogging !== false; // Default true

    const userName = getDisplayNameForUser(authedUser);
    const sessionId = generateSessionId();
    const logger = enableLogging ? createSessionLogger(sessionId) : null;

    console.log(`[AI Wizard V2 Stream] Starting session ${sessionId}`);

    // Set up SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable nginx buffering
    });

    const sendEvent = (event, data) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      // Phase 1: Generate outline (get status messages)
      sendEvent('status', { message: 'Analyzing your content...', phase: 'outline' });

      const outline = await generateOutline(raw, {
        userName,
        targetLang: lang,
        vendor,
        onLog: logger ? (data) => logger.logPhase1(data) : null,
      });

      // Send status messages to client
      const statusMessages = outline.statusMessages || [];
      sendEvent('messages', { statusMessages, total: outline.slides.length });

      // Start streaming status messages with delays
      let messageIndex = 0;
      const messageInterval = setInterval(() => {
        if (messageIndex < statusMessages.length) {
          sendEvent('status', {
            message: statusMessages[messageIndex],
            progress: Math.round(((messageIndex + 1) / statusMessages.length) * 80),
            phase: 'refine',
          });
          messageIndex++;
        }
      }, 1500); // Show a new message every 1.5 seconds

      // Phase 2: Separate structural vs content slides
      const { structuralSlides, contentGroups } = separateSlidesForProcessing(outline.slides);
      const langCode = outline.metadata.requestedLang || outline.metadata.detectedLang || 'en';

      // Only send content slides to AI refinement
      let refinedContentSlides = [];
      if (contentGroups.length > 0) {
        refinedContentSlides = await refineAllSlideGroups(contentGroups, {
          lang: langCode,
          vendor,
          batchSize: 6,
          presentationContext: {
            title: outline.title,
            summary: outline.summary,
          },
          onLog: logger ? (data) => logger.logPhase2Call(data) : null,
        });
      }

      // Stop message streaming
      clearInterval(messageInterval);

      // Combine structural + content slides, sorted by original index
      const allSlides = [...structuralSlides, ...refinedContentSlides]
        .sort((a, b) => a.originalIndex - b.originalIndex);

      // Validate and fix slides to meet minimum requirements
      const validatedSlides = validateAndFixRefinedSlides(allSlides);

      // Assemble deck with automatic title slide
      const { cryptoUuid } = await import('../../../shared/slide-types/helpers.js');
      const deck = {
        format: 'slidecreator.deck',
        version: 1,
        title: outline.title,
        theme: themeFromRequest || (sandboxEnabled() ? sandboxDefaultThemeId() : 'default'),
        slides: [
          // Automatic title slide first
          {
            id: cryptoUuid(),
            type: 'title-slide',
            content: {
              title: outline.title || 'Presentation',
              subtitle: outline.subtitle || '',
              background: 'lime',
            },
            notes: '',
            _aiReasoning: 'Automatic title slide',
          },
          // Then all other slides
          ...validatedSlides.map((refined) => ({
            id: cryptoUuid(),
            type: refined.type,
            content: refined.content,
            notes: '',
            _aiReasoning: refined.reasoning,
          })),
        ],
      };

      const parts = deckToPresentationParts(deck);

      // Create presentation
      sendEvent('status', { message: 'Saving your presentation...', progress: 90, phase: 'save' });

      const created = await createPresentation(repoRoot, {
        title: parts.title,
        theme: themeFromRequest || (sandboxEnabled() ? sandboxDefaultThemeId() : parts.theme),
        ownerEmail: authedUser?.email || null,
        lang: lang || undefined,
        ...(settingsFromRequest ? { settings: settingsFromRequest } : {}),
        ...(notionSourcePageId ? { notionSourcePageId } : {}),
      });

      const updated = await updatePresentation(repoRoot, created.id, {
        ...created,
        title: parts.title,
        slides: parts.slides,
      });

      // Finalize logging
      if (logger) {
        logger.finalize(deck, {
          sessionId,
          totalSlides: updated.slides?.length || 0,
          endpoint: 'wizard-v2/stream',
        });
      }

      // Send final result
      sendEvent('complete', {
        presentation: updated,
        sessionId,
        slideCount: updated.slides?.length || 0,
      });

    } catch (e) {
      console.error('[AI Wizard V2 Stream] Error:', e);

      // Log the error too
      if (logger) {
        try {
          logger.finalize({ error: e?.message }, { sessionId, failed: true });
        } catch { /* ignore logging errors */ }
      }

      sendEvent('error', {
        error: e?.message || 'Deck generation failed',
      });
    }

    res.end();
    return true;
  }

  // AI Wizard: generate slides to append to an existing presentation (editor flow).
  if (url.pathname === '/api/ai/append-slides' && req.method === 'POST') {
    const body = await json(req);
    const raw = typeof body?.raw === 'string' ? body.raw : '';
    if (!raw.trim()) return badRequest(res, 'Expected { raw: "..." }');
    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const lang =
      body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : null;

    const existingDeck =
      body?.deck && typeof body.deck === 'object'
        ? body.deck
        : body?.presentation && typeof body.presentation === 'object'
        ? presentationToDeck(body.presentation)
        : null;

    const slidesDeck = await generateSlidesToAppendFromRawContent(raw, {
      existingDeck,
      targetLang: lang,
      vendor,
    });

    // Normalize into internal slide format so validation is stable and ids exist.
    const parts = deckToPresentationParts(slidesDeck);
    const slides = Array.isArray(parts?.slides) ? parts.slides : [];

    // Extra safety: ensure required image URLs are never blank.
    for (const s of slides) {
      if (!s || typeof s !== 'object') continue;
      if (
        (s.type === 'image-slide' || s.type === 'image-text-slide') &&
        (!s.content ||
          typeof s.content !== 'object' ||
          typeof s.content.image !== 'string' ||
          !s.content.image.trim())
      ) {
        s.content = s.content && typeof s.content === 'object' ? s.content : {};
        s.content.image = '/assets/images/backgrounds/backgroundpic-1.jpg';
      }
    }

    serveJson(res, 200, { slides });
    return true;
  }

  // AI-assisted slide conversion: convert a slide to a different type using AI.
  if (url.pathname === '/api/ai/convert-slide' && req.method === 'POST') {
    const body = await json(req);
    const slide = body?.slide;
    const toType = typeof body?.toType === 'string' ? body.toType.trim() : '';
    if (!slide || typeof slide !== 'object') {
      return badRequest(res, 'Expected { slide: {...}, toType: "..." }');
    }
    if (!toType) {
      return badRequest(res, 'Expected { toType: "..." }');
    }

    const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
    const lang =
      body?.lang === 'nl' || body?.lang === 'en-GB' ? body.lang : 'nl';

    try {
      const converted = await convertSlideWithAi(slide, toType, {
        vendor,
        lang,
      });
      serveJson(res, 200, { slide: converted });
    } catch (e) {
      const statusCode = e?.statusCode || 500;
      serveJson(res, statusCode, { error: e?.message || 'Conversion failed' });
    }
    return true;
  }

  return false;
}




