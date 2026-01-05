import crypto from 'node:crypto';
import { parseCookies } from '../utils/cookies.js';

const COOKIE_NAME = 'sb_session';

function base64url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64urlToBuf(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const b64 = (s + pad)
    .replaceAll('-', '+')
    .replaceAll('_', '/');
  return Buffer.from(b64, 'base64');
}

function getAdminEmail() {
  return String(
    process.env.AUTH_ADMIN_EMAIL || 'jaap@ciiic.nl'
  )
    .trim()
    .toLowerCase();
}

function getSecret() {
  const s = String(process.env.AUTH_SECRET || '').trim();
  if (!s)
    throw new Error(
      'AUTH_SECRET is required when auth is enabled'
    );
  return s;
}

function getCookieDomain() {
  const d = String(process.env.COOKIE_DOMAIN || '').trim();
  return d || null;
}

function deriveSalt(secret, email) {
  return crypto
    .createHmac('sha256', secret)
    .update(`pw:${email.toLowerCase()}`)
    .digest()
    .subarray(0, 16);
}

function derivePwKey(secret, email, password) {
  const salt = deriveSalt(secret, email);
  return crypto.scryptSync(
    String(password || ''),
    salt,
    32
  );
}

let cachedUsers = null;
let warnedAuthMisconfig = false;

export function authEnabled() {
  const hasUsers =
    !!String(process.env.AUTH_USERS_JSON || '').trim() ||
    !!String(process.env.AUTH_USERS_B64 || '').trim();
  const hasSecret = !!String(
    process.env.AUTH_SECRET || ''
  ).trim();
  if (hasUsers && !hasSecret && !warnedAuthMisconfig) {
    warnedAuthMisconfig = true;
    // eslint-disable-next-line no-console
    console.warn(
      '[auth] AUTH_USERS_* is set but AUTH_SECRET is missing; auth disabled until configured.'
    );
  }
  return hasUsers && hasSecret;
}

export function devAuthBypassEnabled() {
  const v = String(process.env.AUTH_DEV_BYPASS || '')
    .trim()
    .toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

export function devBypassUser() {
  return {
    email: 'dev@local',
    role: 'admin',
    name: 'Dev',
    isAdmin: true,
    v: 'dev',
  };
}

export function getUsers() {
  if (cachedUsers) return cachedUsers;
  let raw = String(
    process.env.AUTH_USERS_JSON || ''
  ).trim();
  const rawB64 = String(
    process.env.AUTH_USERS_B64 || ''
  ).trim();
  if (!raw && rawB64) {
    try {
      raw = Buffer.from(rawB64, 'base64').toString('utf8');
    } catch {
      raw = '';
    }
  }
  if (!raw) return (cachedUsers = new Map());

  const adminEmail = getAdminEmail();
  const secret = getSecret();
  const obj = JSON.parse(raw);
  const out = new Map();

  for (const [emailRaw, cfg] of Object.entries(obj || {})) {
    const email = String(emailRaw || '')
      .trim()
      .toLowerCase();
    if (!email) continue;
    const password =
      typeof cfg === 'string'
        ? cfg
        : String(cfg?.password || '');
    if (!password) continue;
    const name =
      typeof cfg === 'object' && cfg?.name
        ? String(cfg.name).trim()
        : '';
    const roleRaw =
      typeof cfg === 'object' && cfg?.role
        ? String(cfg.role)
        : email === adminEmail
        ? 'admin'
        : 'user';
    const role = roleRaw === 'admin' ? 'admin' : 'user';
    const key = derivePwKey(secret, email, password);
    const v = base64url(key).slice(0, 12);
    out.set(email, { email, role, name, key, v });
  }
  cachedUsers = out;
  return out;
}

function sign(secret, payloadB64) {
  return base64url(
    crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest()
  );
}

export function getUserFromRequest(req) {
  if (!authEnabled())
    return {
      email: 'anonymous',
      role: 'admin',
      isAdmin: true,
    };
  if (devAuthBypassEnabled()) return devBypassUser();
  const secret = getSecret();
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;

  const [payloadB64, sig] = String(token).split('.');
  if (!payloadB64 || !sig) return null;
  const expected = sign(secret, payloadB64);
  try {
    if (
      !crypto.timingSafeEqual(
        Buffer.from(sig),
        Buffer.from(expected)
      )
    )
      return null;
  } catch {
    return null;
  }

  let payload = null;
  try {
    payload = JSON.parse(
      base64urlToBuf(payloadB64).toString('utf8')
    );
  } catch {
    return null;
  }

  const now = Date.now();
  if (!payload?.exp || Number(payload.exp) < now)
    return null;
  const email = String(payload?.email || '').toLowerCase();
  if (!email) return null;

  const users = getUsers();
  const u = users.get(email);
  if (!u) return null;
  if (String(payload?.v || '') !== String(u.v)) return null;

  const adminEmail = getAdminEmail();
  const role =
    u.role === 'admin' || email === adminEmail
      ? 'admin'
      : 'user';
  return {
    email,
    role,
    name: u.name || '',
    isAdmin: role === 'admin',
  };
}

function isHttpsRequest(req) {
  const xf = String(
    req.headers?.['x-forwarded-proto'] || ''
  ).toLowerCase();
  if (xf === 'https') return true;
  const force = String(
    process.env.SECURE_COOKIES || ''
  ).trim();
  if (force === '1' || force.toLowerCase() === 'true')
    return true;
  return false;
}

export function setSessionCookie(
  req,
  res,
  user,
  { days = 30 } = {}
) {
  const secret = getSecret();
  const exp = Date.now() + days * 24 * 60 * 60 * 1000;
  const payload = {
    email: user.email,
    role: user.role,
    name: user.name || '',
    exp,
    v: user.v,
  };
  const payloadB64 = base64url(JSON.stringify(payload));
  const sig = sign(secret, payloadB64);
  const token = `${payloadB64}.${sig}`;

  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor((exp - Date.now()) / 1000)}`,
  ];

  // Add cookie domain for cross-subdomain SSO
  const domain = getCookieDomain();
  if (domain) parts.push(`Domain=${domain}`);

  if (isHttpsRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req, res) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];

  // Include domain when clearing to match the original cookie
  const domain = getCookieDomain();
  if (domain) parts.push(`Domain=${domain}`);

  if (isHttpsRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function verifyLogin(emailRaw, passwordRaw) {
  if (!authEnabled())
    return {
      email: 'anonymous',
      role: 'admin',
      isAdmin: true,
      v: 'anon',
    };
  if (devAuthBypassEnabled()) return devBypassUser();
  const email = String(emailRaw || '')
    .trim()
    .toLowerCase();
  const password = String(passwordRaw || '');
  const users = getUsers();
  const u = users.get(email);
  if (!u) return null;
  const secret = getSecret();
  const candidate = derivePwKey(secret, email, password);
  try {
    if (!crypto.timingSafeEqual(candidate, u.key))
      return null;
  } catch {
    return null;
  }
  const adminEmail = getAdminEmail();
  const role =
    u.role === 'admin' || email === adminEmail
      ? 'admin'
      : 'user';
  return {
    email,
    role,
    name: u.name || '',
    isAdmin: role === 'admin',
    v: u.v,
  };
}
