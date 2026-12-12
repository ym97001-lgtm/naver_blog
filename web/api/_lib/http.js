// Session cookie, JSON replies and request guards shared by every function.
// The session is a signed cookie (HMAC-SHA256 with SESSION_SECRET); there is no user table:
// the only user is the owner bound on first Naver login (see auth/callback.js).
import crypto from 'node:crypto';

export const SITE = process.env.PUBLIC_URL || 'https://blog-manager-eeoneyhad.vercel.app';
const COOKIE = 'gs';
const DAY = 86_400;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET missing');
  return s;
}
const mac = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

export function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${mac(body)}`;
}
export function verify(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

export function cookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => {
    const i = c.indexOf('=');
    return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))];
  }));
}
export function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export const sessionCookie = (user) => cookie(COOKIE, sign({ ...user, exp: Date.now() + 30 * DAY * 1000 }), 30 * DAY);
export const clearSession = () => cookie(COOKIE, '', 0);
export const session = (req) => verify(cookies(req)[COOKIE]);

export function json(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Writes must come from this site's own pages (the cookie is SameSite=Lax as a second line). */
export function sameOrigin(req) {
  const origin = req.headers.origin;
  return !origin || new URL(origin).host === req.headers.host;
}

/** Naver session, or null (also when SESSION_SECRET is not set, as on preview deployments). */
export function safeSession(req) {
  try { return session(req); } catch { return null; }
}

/** The owner (Naver login or a linked device), or null after replying 401/403. */
export async function requireUser(req, res) {
  if (req.method !== 'GET' && !sameOrigin(req)) { json(res, 403, { error: 'origin' }); return null; }
  const s = safeSession(req);
  if (s) return s;
  const { linked } = await import('./device.js');
  if (await linked(req)) return { nick: '기기 연결', via: 'device' };
  json(res, 401, { error: 'login' });
  return null;
}

export async function readBody(req, limit = 300_000) {
  if (req.body && typeof req.body === 'object') return req.body;
  let size = 0;
  const chunks = [];
  for await (const ch of req) {
    size += ch.length;
    if (size > limit) throw Object.assign(new Error('too large'), { code: 413 });
    chunks.push(ch);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}
