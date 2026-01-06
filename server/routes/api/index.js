import { notFound, unauthorized } from '../../utils/http.js';
import { authEnabled, getUserFromRequest } from '../../auth/auth.js';
import { getFeatureFlags } from '../../config/feature-flags.js';
import { sandboxEnabled } from '../../config/sandbox.js';
import { ensureSandboxUser } from '../../auth/sandbox.js';

import { handleAuth } from './auth.js';
import { handleFollowPublic } from './follow.js';
import { handleFollowCodes } from './follow-codes.js';
import { handlePresentSessions } from './present-sessions.js';
import { handleAssets } from './assets.js';
import { handleSlideTypes } from './slide-types.js';
import { handleThemes } from './themes.js';
import { handleImageLibrary } from './image-library.js';
import { handlePresentations } from './presentations.js';
import { handleAi } from './ai.js';
import { handleNotion } from './notion.js';
import { handleUploads } from './uploads.js';
import { handleExports } from './export.js';
import { handlePublish } from './publish.js';
import { handleQuestions } from './questions.js';
import { handleSettings } from './settings.js';
import { handleSlideLibrary } from './slide-library.js';
import { handleMedia } from './media.js';
import { handleConvert } from './convert.js';

export async function handleApi({ repoRoot, req, res, url }) {
  // Auth routes are special: some of them are allowed without a prior session.
  if (await handleAuth({ repoRoot, req, res, url })) return;

  // Public endpoints (must be accessible without auth; used by audience devices).
  if (await handleFollowPublic({ repoRoot, req, res, url })) return;
  if (await handleFollowCodes({ repoRoot, req, res, url })) return;

  // Sandbox mode: auto-provision a per-visitor guest session (cookie) and treat as authenticated.
  // This keeps per-visitor presentation isolation without a login screen.
  const authedUser = sandboxEnabled()
    ? ensureSandboxUser(req, res)
    : getUserFromRequest(req);
  if (!sandboxEnabled() && authEnabled() && !authedUser)
    return unauthorized(res);

  const ctx = { repoRoot, req, res, url, authedUser };
  const flags = getFeatureFlags();

  if (await handlePresentSessions(ctx)) return;
  if (await handleAssets(ctx)) return;
  if (await handleSlideTypes(ctx)) return;
  if (await handleThemes(ctx)) return;
  if (await handleImageLibrary(ctx)) return;
  if (await handleMedia(ctx)) return;
  if (await handlePresentations(ctx)) return;
  if (await handleNotion(ctx)) return;
  if (!flags.disableAi && (await handleAi(ctx))) return;
  if (!flags.disableAi && (await handleConvert(ctx))) return;
  if (!flags.disableUploads && (await handleUploads(ctx))) return;
  if (await handleExports(ctx)) return;
  if (await handlePublish(ctx)) return;
  if (await handleQuestions(ctx)) return;
  if (await handleSettings(ctx)) return;
  if (await handleSlideLibrary(ctx)) return;

  return notFound(res);
}


