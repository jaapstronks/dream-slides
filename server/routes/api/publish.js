import {
  newPublishId,
  removePublishedEntry,
  updatePublishedSlug,
  upsertPublishedEntry,
} from '../../storage/published.js';
import { getPresentation, updatePresentation } from '../../storage/presentations.js';
import { pickOgImageUrlFromPresentation } from '../../utils/og-image.js';
import { notFound, serveJson, unauthorized } from '../../utils/http.js';
import { canWritePresentation } from '../../utils/presentation-authz.js';
import { maybeFireWebhook } from '../../utils/webhooks.js';

export async function handlePublish({ repoRoot, req, res, url, authedUser }) {
  // Publish (public share link)
  const publishMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/publish$/
  );
  if (publishMatch && req.method === 'POST') {
    const id = publishMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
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
    await updatePresentation(repoRoot, id, nextPres, {
      actorEmail: authedUser?.email || null,
    });

    await maybeFireWebhook(repoRoot, req, {
      event: 'presentation.published',
      pres: nextPres,
      authedUser,
      extra: {
        publishId: entry.publishId,
        slug: entry.slug,
        path: `/p/${entry.publishId}-${entry.slug}`,
        ogImageUrl: entry.ogImageUrl || '',
      },
    });

    serveJson(res, 200, {
      publishId: entry.publishId,
      slug: entry.slug,
      path: `/p/${entry.publishId}-${entry.slug}`,
      ogImageUrl: entry.ogImageUrl || '',
    });
    return true;
  }

  // Depublish (disable public link)
  if (publishMatch && req.method === 'DELETE') {
    const id = publishMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const publishId = String(pres?.published?.id || '').trim();
    if (publishId) await removePublishedEntry(repoRoot, publishId);

    const nextPres = { ...pres };
    delete nextPres.published;
    await updatePresentation(repoRoot, id, nextPres, {
      actorEmail: authedUser?.email || null,
    });

    serveJson(res, 200, { ok: true });
    return true;
  }

  // Update published slug (cosmetic, but controls canonical URL)
  const slugMatch = url.pathname.match(
    /^\/api\/presentations\/([^/]+)\/publish\/slug$/
  );
  if (slugMatch && req.method === 'PATCH') {
    const id = slugMatch[1];
    const pres = await getPresentation(repoRoot, id);
    if (!pres) return notFound(res);
    if (!canWritePresentation({ user: authedUser, pres }))
      return unauthorized(res);

    const publishId = String(pres?.published?.id || '').trim();
    if (!publishId) {
      serveJson(res, 400, { error: 'Not published' });
      return true;
    }

    let body = {};
    try {
      const raw = await new Promise((resolve, reject) => {
        let buf = '';
        req.on('data', (c) => (buf += c));
        req.on('end', () => resolve(buf));
        req.on('error', reject);
      });
      body = raw ? JSON.parse(raw) : {};
    } catch {
      body = {};
    }
    const nextSlug = body?.slug;
    const entry = await updatePublishedSlug(repoRoot, publishId, nextSlug);

    const nextPres = {
      ...pres,
      published: {
        ...(pres.published && typeof pres.published === 'object' ? pres.published : {}),
        id: publishId,
        slug: entry.slug,
        modified: entry.modified,
      },
    };
    await updatePresentation(repoRoot, id, nextPres, {
      actorEmail: authedUser?.email || null,
    });

    serveJson(res, 200, {
      publishId,
      slug: entry.slug,
      path: `/p/${publishId}-${entry.slug}`,
    });
    return true;
  }

  return false;
}




