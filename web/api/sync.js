// 기기 연결: make the link on the first device, join it on the others with the code.
// GET   → { exists, linked }
// POST  { action: 'create' }        → { code }   (only when no link exists yet)
// POST  { action: 'join', code }    → { ok }
// POST  { action: 'rotate' }        → { code }   (linked devices or the Naver owner only)
// POST  { action: 'leave' }         → { ok }     (this device only)
import { json, readBody, sameOrigin, safeSession } from './_lib/http.js';
import { space, linked, matches, create, rotate, linkCookie, unlinkCookie, pretty, normalize } from './_lib/device.js';


export default async function handler(req, res) {
  try {
    if (req.method === 'GET') return json(res, 200, { exists: Boolean(await space()), linked: await linked(req) });
    if (req.method !== 'POST' || !sameOrigin(req)) return json(res, 405, { error: 'method' });
    const b = await readBody(req, 2_000);
    if (b.action === 'create') {
      const code = await create();
      if (!code) return json(res, 409, { error: 'exists' });
      res.setHeader('Set-Cookie', linkCookie(code));
      return json(res, 200, { code: pretty(code) });
    }
    if (b.action === 'join') {
      const s = await space({ fresh: true });
      if (!s) return json(res, 404, { error: 'none' });
      if (normalize(b.code).length !== 24 || !matches(s, b.code)) return json(res, 403, { error: 'code' });
      res.setHeader('Set-Cookie', linkCookie(b.code));
      return json(res, 200, { ok: true });
    }
    if (b.action === 'rotate') {
      if (!(await linked(req)) && !safeSession(req)) return json(res, 401, { error: 'login' });
      const code = await rotate();
      res.setHeader('Set-Cookie', linkCookie(code));
      return json(res, 200, { code: pretty(code) });
    }
    if (b.action === 'leave') {
      res.setHeader('Set-Cookie', unlinkCookie());
      return json(res, 200, { ok: true });
    }
    return json(res, 400, { error: 'action' });
  } catch (e) {
    console.error('sync', e.message);
    return json(res, e.code === 413 ? 413 : e instanceof SyntaxError ? 400 : 500, { error: 'server' });
  }
}
