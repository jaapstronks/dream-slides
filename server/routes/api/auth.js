import {
  authEnabled,
  clearSessionCookie,
  devAuthBypassEnabled,
  devBypassUser,
  getUserFromRequest,
  setSessionCookie,
  verifyLogin,
} from '../../auth/auth.js';
import { json, serveJson, unauthorized } from '../../utils/http.js';
import { getFeatureFlags } from '../../config/feature-flags.js';
import { readUserSettings } from '../../storage/settings.js';
import { sandboxEnabled } from '../../config/sandbox.js';
import { ensureSandboxUser } from '../../auth/sandbox.js';

export async function handleAuth({ repoRoot, req, res, url }) {
  if (url.pathname === '/api/auth/dev-login' && req.method === 'POST') {
    if (!devAuthBypassEnabled())
      return unauthorized(res, 'Dev bypass disabled');
    // If auth isn't enabled, /api/auth/me already returns an admin user, but
    // setting a session cookie makes the client path identical.
    if (authEnabled()) setSessionCookie(req, res, devBypassUser());
    serveJson(res, 200, { user: devBypassUser() });
    return true;
  }

  if (url.pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await json(req);
    const email = typeof body?.email === 'string' ? body.email : '';
    const password =
      typeof body?.password === 'string' ? body.password : '';
    const user = verifyLogin(email, password);
    if (!user)
      return unauthorized(res, 'Invalid email/password');
    setSessionCookie(req, res, user);
    serveJson(res, 200, {
      user: {
        email: user.email,
        role: user.role,
        name: user.name || '',
        isAdmin: user.isAdmin,
      },
    });
    return true;
  }

  if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
    clearSessionCookie(req, res);
    serveJson(res, 200, { ok: true });
    return true;
  }

  if (url.pathname === '/api/auth/me' && req.method === 'GET') {
    // Sandbox mode: /me must reflect the sandbox guest (not the auth-less "anonymous admin" user),
    // otherwise the client will treat the user as admin and show global/workspace data.
    const u = sandboxEnabled()
      ? ensureSandboxUser(req, res)
      : getUserFromRequest(req);
    if (!sandboxEnabled() && !u && authEnabled())
      return unauthorized(res);
    let outUser = u;
    try {
      if (u?.email) {
        const s = await readUserSettings(repoRoot, u.email);
        const name = String(s?.profile?.name || '').trim();
        if (name) outUser = { ...u, name };
      }
    } catch {
      // ignore settings load failures; /me should stay reliable
    }
    serveJson(res, 200, { user: outUser, features: getFeatureFlags() });
    return true;
  }

  return false;
}










