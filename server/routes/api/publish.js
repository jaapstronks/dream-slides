import {
  newPublishId,
  upsertPublishedEntry,
} from '../../storage/published.js';
import { getPresentation, updatePresentation } from '../../storage/presentations.js';
import { pickOgImageUrlFromPresentation } from '../../utils/og-image.js';
import { notFound, serveJson, unauthorized } from '../../utils/http.js';

export async function handlePublish({ repoRoot, req, res, url, authedUser }) {
  // Publish (public share link)
  const publishMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/publish$/
  );
  if (publishMatch && req.method === 'POST') {
    const id = publishMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!authedUser?.isAdmin && pres?.ownerEmail !== authedUser?.email)
      return unauthorized(res);

    // Important: generating a pixel-perfect "first slide screenshot" client-side
    // is unreliable across browsers due to canvas/SVG security restrictions.
    // Instead, pick a strong representative image from the first slide (bg image,
    // main image, first logo, etc.) so social previews are stable everywhere.
    const ogImageUrl =
      pickOgImageUrlFromPresentation(pres) ||
      '/assets/images/slides-previewimage.png';

    const publishId =
      typeof pres?.published?.id === 'string' && pres.published.id
        ? pres.published.id
        : newPublishId();

    const entry = await upsertPublishedEntry(repoRoot, {
      publishId,
      presentationId: pres.id,
      title: pres.title,
      ogImageUrl,
    });

    // Persist back onto the presentation document as well (handy for exports/UI).
    const nextPres = {
      ...pres,
      published: {
        id: entry.publishId,
        slug: entry.slug,
        ogImageUrl: entry.ogImageUrl || '',
        created: entry.created,
        modified: entry.modified,
      },
    };
    await updatePresentation(repoRoot, id, nextPres);

    serveJson(res, 200, {
      publishId: entry.publishId,
      slug: entry.slug,
      path: `/p/${entry.publishId}-${entry.slug}`,
      ogImageUrl: entry.ogImageUrl || '',
    });
    return true;
  }

  return false;
}




