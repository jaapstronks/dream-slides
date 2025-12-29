import { methodNotAllowed, serveJson } from '../../../utils/http.js';
import {
  getFollowStateForPresentation,
} from '../../../storage/present-sessions.js';
import { getPresentation } from '../../../storage/presentations.js';
import { computeAudienceCapabilitiesFromState } from './helpers.js';

export async function handleFollowState({ repoRoot, req, res }, presentationId) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  const state = await getFollowStateForPresentation(repoRoot, presentationId);
  const pres = await getPresentation(repoRoot, presentationId);
  serveJson(res, 200, {
    ...state,
    capabilities: computeAudienceCapabilitiesFromState(state, pres),
  });
  return true;
}













