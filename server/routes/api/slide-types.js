import { serveJson } from '../../utils/http.js';
import { SLIDE_TYPES } from '../../../shared/slide-types.js';

export async function handleSlideTypes({ req, res, url }) {
  // Slide type metadata (for editor UI). Keeps client/server in sync.
  if (url.pathname === '/api/slide-types' && req.method === 'GET') {
    const meta = {};
    for (const [key, def] of Object.entries(SLIDE_TYPES)) {
      meta[key] = {
        label: def.label,
        fields: def.fields,
        defaults: def.defaults,
        themeId:
          typeof def.themeId === 'string' && def.themeId.trim()
            ? def.themeId.trim()
            : undefined,
        defaultsByLang:
          def.defaultsByLang && typeof def.defaultsByLang === 'object'
            ? def.defaultsByLang
            : undefined,
      };
    }
    serveJson(res, 200, meta);
    return true;
  }
  return false;
}








