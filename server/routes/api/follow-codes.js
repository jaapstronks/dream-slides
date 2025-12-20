import { createFollowCode, resolveFollowCode } from '../../storage/follow-codes.js';
import { badRequest, methodNotAllowed, serveJson } from '../../utils/http.js';

export async function handleFollowCodes({ repoRoot, req, res, url }) {
  if (url.pathname.startsWith('/api/follow-codes')) {
    console.log(`[Follow Codes] Handler called: ${req.method} ${url.pathname}`);
  }
  
  // POST /api/follow-codes - Create a new 4-letter code for a follow URL
  if (url.pathname === '/api/follow-codes' && req.method === 'POST') {
    try {
      const body = JSON.parse(await readRequestBody(req));
      const { followUrl } = body;
      
      if (typeof followUrl !== 'string' || !followUrl.trim()) {
        return badRequest(res, 'followUrl is required');
      }
      
      // Validate that it's a follow URL
      if (!followUrl.startsWith('/follow/')) {
        return badRequest(res, 'Invalid follow URL format');
      }
      
      const code = await createFollowCode(repoRoot, followUrl.trim());
      return serveJson(res, 200, { code });
    } catch (error) {
      return badRequest(res, `Failed to create code: ${error.message}`);
    }
  }
  
  // GET /api/follow-codes/:code - Resolve a 4-letter code to a follow URL
  const resolveMatch = url.pathname.match(/^\/api\/follow-codes\/([A-Z]{4})$/i);
  if (resolveMatch && req.method === 'GET') {
    const code = resolveMatch[1].toUpperCase();
    console.log(`[Follow Codes] Resolving code: ${code}`);
    
    try {
      const followUrl = await resolveFollowCode(repoRoot, code);
      
      if (!followUrl) {
        console.log(`[Follow Codes] Code not found: ${code}`);
        return badRequest(res, 'Code not found or expired');
      }
      
      console.log(`[Follow Codes] Resolved ${code} -> ${followUrl}`);
      return serveJson(res, 200, { followUrl });
    } catch (error) {
      console.error(`[Follow Codes] Error resolving ${code}:`, error);
      return badRequest(res, `Failed to resolve code: ${error.message}`);
    }
  }
  
  if (url.pathname.startsWith('/api/follow-codes')) {
    return methodNotAllowed(res, ['GET', 'POST']);
  }
  
  return false;
}

async function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      resolve(body);
    });
    req.on('error', reject);
  });
}