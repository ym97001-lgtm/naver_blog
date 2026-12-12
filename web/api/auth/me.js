import { safeSession, json, clearSession, sameOrigin } from '../_lib/http.js';
import { linked, unlinkCookie } from '../_lib/device.js';

/** GET: who is signed in (Naver login, else a linked device). POST: sign out of both. */
export default async function handler(req, res) {
  if (req.method === 'POST') {
    if (!sameOrigin(req)) return json(res, 403, { error: 'origin' });
    res.setHeader('Set-Cookie', [clearSession(), unlinkCookie()]);
    return json(res, 200, { user: null });
  }
  const s = safeSession(req);
  const user = s ? { nick: s.nick, via: 'naver' } : (await linked(req)) ? { nick: '기기 연결', via: 'device' } : null;
  json(res, 200, { user, configured: Boolean(process.env.NAVER_CLIENT_ID && process.env.SESSION_SECRET) });
}
