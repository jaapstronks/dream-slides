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
} from '../../utils/ai.js';
import { getLlmStatus } from '../../utils/llm/config.js';

const NAME_BY_EMAIL_FALLBACK = {
  'jaap@ciiic.nl': 'Jaap Stronks',
  'annemaryn@ciiic.nl': 'Annemaryn Koedood',
  'heleen@ciiic.nl': 'Heleen Rouw',
  'dominique@ciiic.nl': 'Dominique van Ratingen',
  'christel@ciiic.nl': 'Christel van Grinsven',
  'ferry@ciiic.nl': 'Ferry Hogenboom',
  'joram.nauta@tno.nl': 'Joram Nauta',
  'gjalt.loots@tno.nl': 'Gjalt Loots',
};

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

    const email = String(authedUser?.email || '').toLowerCase();
    const userName = String(
      authedUser?.name || NAME_BY_EMAIL_FALLBACK[email] || ''
    ).trim();
    const deck = await generateDeckJsonFromRawContent(raw, {
      userName,
      targetLang: lang,
      vendor,
    });
    const parts = deckToPresentationParts(deck);

    const created = await createPresentation(repoRoot, {
      title: parts.title,
      // Theme is chosen by the user at creation time; do not let the model/environment decide.
      theme: themeFromRequest || parts.theme,
      ownerEmail: authedUser?.email || null,
      lang: lang || undefined,
    });
    const updated = await updatePresentation(repoRoot, created.id, {
      ...created,
      title: parts.title,
      slides: parts.slides,
    });
    serveJson(res, 201, updated);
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

  return false;
}




