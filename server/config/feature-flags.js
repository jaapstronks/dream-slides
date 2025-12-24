import { getLlmStatus } from '../utils/llm/config.js';

function truthy(v) {
  const s = String(v || '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes' || s === 'on';
}

export function getFeatureFlags() {
  const demoMode = truthy(process.env.DEMO_MODE);
  const disableAi = demoMode || truthy(process.env.DISABLE_AI);
  const disableUploads = demoMode || truthy(process.env.DISABLE_UPLOADS);
  const enableNotion = !demoMode && truthy(process.env.NOTION_FEATURE);
  const llm = getLlmStatus();

  const aiAltText =
    !disableAi &&
    llm?.defaultVendor === 'openai' &&
    Array.isArray(llm?.configuredVendors) &&
    llm.configuredVendors.includes('openai');

  return {
    demoMode,
    disableAi,
    disableUploads,
    enableNotion,
    llm,
    aiAltText,
  };
}


