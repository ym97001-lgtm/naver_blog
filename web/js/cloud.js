// Cloud side of the dashboard (Vercel functions under /api): who is signed in (Naver, or this
// device joined with a 기기 연결 code), and keeping my records the same on every device.
// Everything here is a no-op when neither is set up.
import { onLocalSave, pendingChanges, sent, mergeRemote } from './store.js';

let mePromise = null;
/** { user: {nick} | null, configured: boolean } — null when /api is unreachable (local server, offline). */
export function whoAmI({ fresh = false } = {}) {
  if (!mePromise || fresh) {
    mePromise = fetch('api/auth/me', { cache: 'no-store', credentials: 'same-origin' })
      .then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null))
      .then((j) => (j && 'user' in j ? j : null))
      .catch(() => null);
  }
  return mePromise;
}

export async function signOut() {
  await fetch('api/auth/me', { method: 'POST', credentials: 'same-origin' });
  mePromise = null;
}

export async function cloudCall(path, { method = 'GET', json } = {}) {
  const res = await fetch(`api/${path}`, {
    method,
    credentials: 'same-origin',
    headers: json ? { 'Content-Type': 'application/json' } : {},
    body: json ? JSON.stringify(json) : undefined,
    cache: 'no-store',
  });
  if (res.status === 401) throw Object.assign(new Error('로그인이 필요해요'), { code: 401 });
  if (!res.ok) throw Object.assign(new Error('저장하지 못했어요. 잠시 뒤 다시 해 주세요'), { code: res.status, body: await res.json().catch(() => null) });
  return res.json();
}

// ---------- records sync ----------
// Each record carries when it last changed; the cloud and every device keep the newer one per
// record. Unsent changes are remembered on the device and retried, so closing the tab right after
// an edit or going offline loses nothing.
let pushTimer = 0;
let pushing = null;

async function push({ keepalive = false } = {}) {
  clearTimeout(pushTimer);
  const p = pendingChanges();
  if (!Object.keys(p.records).length && !p.settings) return;
  if (keepalive) {
    // Page is closing: fire and forget (the change stays marked unsent until a later start confirms it).
    fetch('api/records', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).catch(() => {});
    return;
  }
  if (pushing) return pushing;
  pushing = cloudCall('records', { method: 'PUT', json: p })
    .then(() => sent(p))
    .catch(() => { /* kept as unsent; retried on the next change, focus or start */ })
    .finally(() => { pushing = null; });
  return pushing;
}

async function pull() {
  try {
    mergeRemote(await cloudCall('records'));
    await push();
  } catch { /* offline: keep working on this device */ }
}

// ---------- 기기 연결 (device link) ----------
// One shared code links my phone and PC before Naver login is set up. The code lives in an
// HttpOnly cookie for the server; this device also keeps a copy so I can show it to the next device.
const CODE_KEY = 'my-link-code';
export const savedLinkCode = () => { try { return localStorage.getItem(CODE_KEY) || ''; } catch { return ''; } };
const keepCode = (code) => { try { if (code) localStorage.setItem(CODE_KEY, code); else localStorage.removeItem(CODE_KEY); } catch { /* storage blocked */ } };

/** { exists, linked } or null when /api is unreachable. */
export async function linkState() {
  try {
    const r = await fetch('api/sync', { cache: 'no-store', credentials: 'same-origin' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function linkCall(action, code) {
  const r = await fetch('api/sync', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(code ? { action, code } : { action }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'server'), { code: r.status });
  return j;
}

/** First device: make the link. Returns the code to type on the other devices. */
export async function linkCreate() {
  const { code } = await linkCall('create');
  keepCode(code);
  await afterLink();
  return code;
}
export async function linkJoin(code) {
  await linkCall('join', code);
  keepCode(code.trim().toUpperCase());
  await afterLink();
}
/** New code; every other device has to join again with it. */
export async function linkRotate() {
  const { code } = await linkCall('rotate');
  keepCode(code);
  return code;
}
export async function linkLeave() {
  await linkCall('leave');
  keepCode('');
  mePromise = null;
}
async function afterLink() {
  await whoAmI({ fresh: true });
  await startRecordSync();
}

let syncing = false;
/** Merge with the cloud at start and whenever the tab comes back; send local changes as they happen. */
export async function startRecordSync() {
  const me = await whoAmI();
  if (!me?.user) return false;
  if (syncing) { await pull(); return true; }
  syncing = true;
  await pull();
  onLocalSave(() => { clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') push({ keepalive: true });
    else pull();
  });
  window.addEventListener('pagehide', () => push({ keepalive: true }));
  return true;
}
