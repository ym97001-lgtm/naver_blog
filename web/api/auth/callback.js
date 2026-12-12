// Step 2 of Naver login: check state, trade the code for a token, read the Naver id,
// and sign the owner in. The first account that ever signs in becomes the owner
// (the Naver app stays in "개발 중", where only ids registered by the owner can sign in at all).
import crypto from 'node:crypto';
import { cookies, cookie, sessionCookie } from '../_lib/http.js';
import { readJson, writeJson } from '../_lib/blob.js';

const back = (res, status, extra = []) => {
  res.writeHead(302, { Location: `/#my?login=${status}`, 'Set-Cookie': [cookie('ns', '', 0), ...extra] });
  res.end();
};

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const state = url.searchParams.get('state') || '';
  const expected = cookies(req).ns || '';
  if (!state || state.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expected))) return back(res, 'state');
  if (url.searchParams.get('error')) return back(res, 'cancel');
  try {
    const q = new URLSearchParams({
      grant_type: 'authorization_code', client_id: process.env.NAVER_CLIENT_ID, client_secret: process.env.NAVER_CLIENT_SECRET,
      code: url.searchParams.get('code') || '', state,
    });
    const tok = await (await fetch(`https://nid.naver.com/oauth2.0/token?${q}`, { method: 'POST' })).json();
    if (!tok.access_token) return back(res, 'token');
    const me = await (await fetch('https://openapi.naver.com/v1/nid/me', { headers: { Authorization: `Bearer ${tok.access_token}` } })).json();
    const id = me?.response?.id;
    if (!id) return back(res, 'profile');
    const nick = String(me.response.nickname || me.response.name || '').slice(0, 30);
    // A failed read throws (caught below) instead of looking like "no owner yet".
    let owner = await readJson('state/owner.json');
    if (!owner) {
      // Create-only: if two first logins race, only one write lands; both then re-read.
      await writeJson('state/owner.json', { id, since: new Date().toISOString() }, null, { createOnly: true }).catch(() => {});
      owner = await readJson('state/owner.json');
    }
    if (!owner || owner.id !== id) return back(res, 'denied');
    return back(res, 'ok', [sessionCookie({ id, nick })]);
  } catch (e) {
    console.error('naver login', e.message);
    return back(res, 'error');
  }
}
