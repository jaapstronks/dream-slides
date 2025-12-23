import { createPresentation, updatePresentation } from '../../../storage/presentations.js';
import { json, serveJson } from '../../../utils/http.js';
import { deckToPresentationParts } from '../../../../shared/slide-types.js';

export async function handlePresentationsImportJson({
  repoRoot,
  req,
  res,
  authedUser,
} = {}) {
  const body = await json(req);
  const deck = body?.deck || body;
  const parts = deckToPresentationParts(deck);
  const created = await createPresentation(repoRoot, {
    title: parts.title,
    theme: parts.theme,
    ownerEmail: authedUser?.email || null,
  });
  const updated = await updatePresentation(
    repoRoot,
    created.id,
    {
      ...created,
      title: parts.title,
      theme: parts.theme,
      slides: parts.slides,
    },
    {
      actorEmail: authedUser?.email || null,
    }
  );
  serveJson(res, 201, updated);
  return true;
}


