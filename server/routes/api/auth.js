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

export async function handleAuth({ req, res, url }) {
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
    const u = getUserFromRequest(req);
    if (!u && authEnabled()) return unauthorized(res);
    serveJson(res, 200, { user: u, features: getFeatureFlags() });
    return true;
  }

  return false;
}










