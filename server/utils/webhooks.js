import { readAppSettings, readUserSettings } from '../storage/settings.js';

function requestOrigin(req) {
  const proto =
    (req?.headers?.['x-forwarded-proto'] &&
      String(req.headers['x-forwarded-proto'])
        .split(',')[0]
        .trim()) ||
    (req?.socket?.encrypted ? 'https' : 'http');
  const host =
    (req?.headers?.['x-forwarded-host'] &&
      String(req.headers['x-forwarded-host'])
        .split(',')[0]
        .trim()) ||
    String(req?.headers?.host || '').trim();
  if (!host) return null;
  if (/[\s\r\n]/.test(host)) return null;
  const p = proto === 'https' ? 'https' : 'http';
  return `${p}://${host}`;
}

function toAbsUrl(origin, path) {
  const p = String(path || '').trim();
  if (!p) return null;
  if (!origin) return null;
  try {
    return new URL(p, origin).href;
  } catch {
    return null;
  }
}

function pickDisplayName({ authedUser, userSettings }) {
  const profileName =
    userSettings?.profile &&
    typeof userSettings.profile === 'object' &&
    typeof userSettings.profile.name === 'string'
      ? String(userSettings.profile.name).trim()
      : '';
  if (profileName) return profileName;
  const authName = typeof authedUser?.name === 'string' ? authedUser.name : '';
  return String(authName || '').trim();
}

async function postJson(url, payload, { timeoutMs = 4500, headers = {} } = {}) {
  const u = String(url || '').trim();
  if (!u) return { ok: false, status: 0, error: 'Missing URL' };

  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const resp = await fetch(u, {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'user-agent': 'presentation-system-webhook/1',
        ...headers,
      },
      body: JSON.stringify(payload || {}),
      signal: ac.signal,
    });
    return { ok: resp.ok, status: resp.status };
  } catch (e) {
    return { ok: false, status: 0, error: String(e?.message || e) };
  } finally {
    clearTimeout(t);
  }
}

function buildCommonPayload({
  event = '',
  authedUser = null,
  userSettings = null,
  pres = null,
  req = null,
  extra = null,
} = {}) {
  const now = new Date().toISOString();
  const origin = requestOrigin(req);

  const presentationId = typeof pres?.id === 'string' ? pres.id : '';
  const editPath = presentationId ? `/app/${presentationId}` : null;
  const editUrl = editPath ? toAbsUrl(origin, editPath) : null;

  const publishId =
    pres?.published && typeof pres.published === 'object'
      ? String(pres.published.id || '').trim()
      : '';
  const publishSlug =
    pres?.published && typeof pres.published === 'object'
      ? String(pres.published.slug || '').trim()
      : '';
  const publicPath =
    publishId && publishSlug ? `/p/${publishId}-${publishSlug}` : null;
  const publicUrl = publicPath ? toAbsUrl(origin, publicPath) : null;

  const email = String(authedUser?.email || '').trim().toLowerCase();
  const name = pickDisplayName({ authedUser, userSettings });

  return {
    event: String(event || '').trim(),
    createdAt: now,
    actor: {
      // This app currently keys users by email; treat email as the stable id.
      id: email || null,
      email: email || null,
      name: name || null,
      role: authedUser?.isAdmin ? 'admin' : 'user',
    },
    presentation: {
      id: presentationId || null,
      title: typeof pres?.title === 'string' ? pres.title : '',
      description:
        typeof pres?.description === 'string' ? pres.description : '',
      theme: typeof pres?.theme === 'string' ? pres.theme : '',
      scope: typeof pres?.scope === 'string' ? pres.scope : 'private',
      published:
        publishId && publishSlug
          ? {
              id: publishId,
              slug: publishSlug,
              path: publicPath,
              url: publicUrl,
            }
          : null,
    },
    links: {
      editPath,
      editUrl,
      publicPath,
      publicUrl,
    },
    ...(extra && typeof extra === 'object' ? { extra } : null),
  };
}

export async function maybeFireWebhook(
  repoRoot,
  req,
  { event = '', pres = null, authedUser = null, extra = null } = {}
) {
  const e = String(event || '').trim();
  if (!e) return;
  if (!repoRoot) return;

  const settings = await readAppSettings(repoRoot);
  const wh =
    settings?.webhooks && typeof settings.webhooks === 'object'
      ? settings.webhooks
      : {};

  const url =
    e === 'presentation.moved_to_workspace'
      ? String(wh.presentationMovedToWorkspaceUrl || '').trim()
      : e === 'presentation.published'
        ? String(wh.presentationPublishedUrl || '').trim()
        : '';
  if (!url) return;

  const email = String(authedUser?.email || '').trim();
  const userSettings = email ? await readUserSettings(repoRoot, email) : null;
  const payload = buildCommonPayload({
    event: e,
    authedUser,
    userSettings,
    pres,
    req,
    extra,
  });

  // Best-effort: never block the API response on webhook delivery.
  void postJson(url, payload, {
    headers: { 'x-sb-event': e },
  }).then((r) => {
    if (!r.ok) {
      // eslint-disable-next-line no-console
      console.warn(
        `[webhook] failed event=${e} status=${r.status} url=${url} err=${r.error || ''}`.trim()
      );
    }
  });
}


