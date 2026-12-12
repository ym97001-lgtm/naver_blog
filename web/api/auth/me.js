import { session, json, clearSession, sameOrigin } from '../_lib/http.js';

/** GET: who is signed in. POST: sign out. */
export default function handler(req, res) {
  if (req.method === 'POST') {
    if (!sameOrigin(req)) return json(res, 403, { error: 'origin' });
    res.setHeader('Set-Cookie', clearSession());
    return json(res, 200, { user: null });
  }
  let s = null;
  try { s = session(req); } catch { /* SESSION_SECRET not set yet: nobody is signed in */ }
  json(res, 200, { user: s ? { nick: s.nick } : null, configured: Boolean(process.env.NAVER_CLIENT_ID && process.env.SESSION_SECRET) });
}
