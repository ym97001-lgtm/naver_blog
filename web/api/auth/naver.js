// Step 1 of Naver login: send the browser to Naver with a one-time state value.
import crypto from 'node:crypto';
import { SITE, cookie } from '../_lib/http.js';

export default function handler(req, res) {
  const id = process.env.NAVER_CLIENT_ID;
  if (!id) { res.writeHead(302, { Location: '/#my?login=unset' }); return res.end(); }
  // Naver always returns to SITE, so the state cookie must be set on SITE's host too.
  if (req.headers.host !== new URL(SITE).host) { res.writeHead(302, { Location: `${SITE}/api/auth/naver` }); return res.end(); }
  const state = crypto.randomBytes(16).toString('base64url');
  const q = new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: `${SITE}/api/auth/callback`, state });
  res.writeHead(302, { Location: `https://nid.naver.com/oauth2.0/authorize?${q}`, 'Set-Cookie': cookie('ns', state, 600) });
  res.end();
}
