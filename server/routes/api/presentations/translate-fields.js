import { getPresentation } from '../../../storage/presentations.js';
import { getFeatureFlags } from '../../../config/feature-flags.js';
import { translateFieldMap } from '../../../utils/ai.js';
import {
  json,
  methodNotAllowed,
  notFound,
  serveJson,
  unauthorized,
} from '../../../utils/http.js';
import {
  normalizeLang,
  otherLang,
} from '../../../utils/translation-status.js';
import { canReadPresentation } from '../../../utils/presentation-authz.js';

export async function handlePresentationTranslateFields(
  { repoRoot, req, res, authedUser } = {},
  id
) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const flags = getFeatureFlags();
  if (flags.disableAi) return notFound(res);

  const body = await json(req);
  const vendor = typeof body?.vendor === 'string' ? body.vendor : null;
  const pres = await getPresentation(repoRoot, id);
  if (!pres) return notFound(res);
  if (!canReadPresentation({ user: authedUser, pres })) return unauthorized(res);

  const from =
    normalizeLang(body?.from) ||
    normalizeLang(pres?.i18n?.active) ||
    normalizeLang(pres?.i18n?.dominant) ||
    'nl';
  const to = normalizeLang(body?.to) || otherLang(from);
  const fields = body?.fields && typeof body.fields === 'object' ? body.fields : {};

  const translations = await translateFieldMap(fields, { from, to, vendor });
  serveJson(res, 200, { ok: true, from, to, translations });
  return true;
}


