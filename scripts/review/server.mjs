// PC contents server: the phone (same Wi-Fi) opens this server's address, gets the same
// dashboard, and uploads photos and videos straight into
//   blog/review/<YYYY-MM-DD>_<가게명>/contents/
// with a memo per photo and per visit. /post later reads that folder.
// Node built-ins only. Run: node scripts/review/server.mjs  (or review-server.cmd)
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { join, resolve, sep, extname, basename } from 'node:path';
import { missing, MEMO_FIELDS, TAGS } from '../../web/js/review-doc.js';
import { WEB, REVIEW, campaign, snapshot, safeName, isDate, index, read, freeFolder, save, withLock, load, view } from './folders.mjs';
import { syncCloud } from './sync.mjs';

const PORT = Number(process.env.REVIEW_PORT || 5180);
const MAX_UPLOAD = 4 * 1024 ** 3;

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.gif']);
const VIDEO = new Set(['.mp4', '.mov', '.m4v', '.3gp', '.webm']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.heic': 'image/heic', '.heif': 'image/heif',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.3gp': 'video/3gpp', '.webm': 'video/webm', '.md': 'text/markdown; charset=utf-8',
};
const TAG_IDS = new Set(TAGS.map(([id]) => id));

// ---------- pairing PIN ----------
mkdirSync(REVIEW, { recursive: true });
const STATE_FILE = join(REVIEW, '.server.json');
const state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
if (!/^\d{6}$/.test(state.pin || '')) {
  state.pin = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  writeFileSync(STATE_FILE, JSON.stringify(state));
}
const fails = new Map(); // ip -> { n, until }

const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function authorized(req, url) {
  if (isLoopback(req)) return true;
  const ip = req.socket.remoteAddress;
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return false;
  const given = req.headers['x-review-pin'] || url.searchParams.get('pin') || '';
  // A phone that has not paired yet sends no PIN; that is not a guess.
  if (!given) return false;
  const ok = given.length === 6 && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(state.pin));
  if (ok) { fails.delete(ip); return true; }
  // 8 wrong PINs lock that device out for 10 minutes; the count starts over afterwards.
  const n = (f && f.until && f.until <= Date.now() ? 0 : f?.n || 0) + 1;
  fails.set(ip, { n, until: n >= 8 ? Date.now() + 10 * 60_000 : 0 });
  return false;
}

/**
 * Only answer requests addressed to this PC by name or LAN IP, from this server's own pages.
 * Stops other websites in the PC's browser (localhost needs no PIN) and DNS-rebinding tricks.
 */
function sameSite(req) {
  const hosts = new Set(['localhost', '127.0.0.1', ...lanUrls().map((u) => new URL(u).hostname)]);
  const host = String(req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  if (!hosts.has(host) && host !== '::1') return false;
  const origin = req.headers.origin;
  return !origin || new URL(origin).host === req.headers.host;
}

function lanUrls() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => `http://${a.address}:${PORT}`);
}

// Windows cannot rename a folder while a file inside is open (upload or video stream).
const busy = new Map(); // folder -> open handles
const hold = (folder) => { busy.set(folder, (busy.get(folder) || 0) + 1); let done = false; return () => { if (!done) { done = true; busy.set(folder, busy.get(folder) - 1); } }; };
const isBusy = (folder) => (busy.get(folder) || 0) > 0;
const conflict = (res) => send(res, 409, { error: 'busy' });

// ---------- request helpers ----------
function send(res, code, body) {
  const json = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(json);
}
async function body(req, limit = 200_000) {
  // JSON only: a form or text/plain post from another site never gets this far.
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw Object.assign(new Error('type'), { code: 415 });
  let size = 0;
  const chunks = [];
  for await (const ch of req) {
    size += ch.length;
    if (size > limit) throw Object.assign(new Error('too large'), { code: 413 });
    chunks.push(ch);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
const clip = (v, n) => String(v ?? '').slice(0, n);

function serveFile(res, file, req) {
  const size = statSync(file).size;
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  // Videos need range requests to show a first frame and to seek on phones.
  if (range) {
    const start = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(res);
}

/** Resolve a path under root; refuse "..", dot files (.env.local, .vercel, .server.json). */
function inside(root, rel) {
  const parts = decodeURIComponent(rel).split(/[\\/]+/).filter(Boolean);
  if (parts.some((p) => p.startsWith('.'))) return null;
  const full = resolve(root, ...parts);
  return full === root || full.startsWith(root + sep) ? full : null;
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname.slice(5);
  if (p === 'ping') {
    const local = isLoopback(req);
    return send(res, 200, { ok: true, server: 'review', local, ...(local ? { pin: state.pin, urls: lanUrls(), root: REVIEW } : {}) });
  }
  if (!authorized(req, url)) return send(res, 401, { error: 'pin' });
  if (p === 'auth') return send(res, 200, { ok: true });

  if (p === 'reviews' && req.method === 'GET') {
    const out = [];
    for (const [key, folder] of index()) {
      const m = read(folder);
      const files = (m.files || []).filter((f) => !f.trashed);
      out.push({ key, folder, date: m.date, status: m.status, photos: files.filter((f) => f.kind === 'image').length, videos: files.filter((f) => f.kind === 'video').length, missing: missing(m) });
    }
    return send(res, 200, out);
  }

  const key = url.searchParams.get('key') || '';
  if (p === 'review' && req.method === 'GET') {
    const got = await load(key);
    if (got) return send(res, 200, view(got.folder, got.m));
    const c = campaign(key);
    return c ? send(res, 200, { folder: null, campaign: snapshot(c) }) : send(res, 404, { error: 'campaign' });
  }

  if (p === 'review' && req.method === 'POST') {
    const b = await body(req);
    return withLock(key, async () => {
      let got = await load(key, b.date, { make: true });
      if (!got) return send(res, 404, { error: 'campaign' });
      let { folder, m } = got;
      if (b.memo && typeof b.memo === 'object') {
        for (const [id] of MEMO_FIELDS) if (id in b.memo) m.memo[id] = clip(b.memo[id], 3000);
      }
      if (typeof b.time === 'string' && /^(\d{2}:\d{2})?$/.test(b.time)) m.time = b.time;
      if (Array.isArray(b.files)) {
        for (const patch of b.files) {
          const f = m.files.find((x) => x.name === patch.name);
          if (!f) continue;
          if ('caption' in patch) f.caption = clip(patch.caption, 300);
          if ('tag' in patch) f.tag = TAG_IDS.has(patch.tag) ? patch.tag : '';
          if ('cover' in patch) { if (patch.cover) m.files.forEach((x) => { x.cover = false; }); f.cover = Boolean(patch.cover); }
        }
      }
      if (Array.isArray(b.order)) {
        const pos = new Map(b.order.map((n, i) => [n, i]));
        m.files.sort((a, z) => (pos.get(a.name) ?? 1e9) - (pos.get(z.name) ?? 1e9));
        m.manualOrder = true;
      }
      if (b.trash) {
        const f = m.files.find((x) => x.name === b.trash && !x.trashed);
        if (f) {
          // Deleting from the phone moves the file aside; nothing is destroyed.
          mkdirSync(join(REVIEW, folder, 'trash'), { recursive: true });
          try {
            await rename(join(REVIEW, folder, 'contents', f.name), join(REVIEW, folder, 'trash', f.name));
          } catch {
            return conflict(res);
          }
          f.trashed = true;
          f.cover = false;
        }
      }
      if (['collecting', 'drafted', 'published'].includes(b.status)) m.status = b.status;
      if (isDate(b.date) && b.date !== m.date) {
        const next = freeFolder(b.date, m.campaign.name, key);
        if (isBusy(folder)) return conflict(res);
        try {
          await rename(join(REVIEW, folder), join(REVIEW, next));
        } catch {
          return conflict(res);
        }
        folder = next;
        m.date = b.date;
      }
      await save(folder, m);
      return send(res, 200, view(folder, m));
    });
  }

  if (p === 'upload' && req.method === 'PUT') {
    const ext = extname(url.searchParams.get('name') || '').toLowerCase();
    const kind = IMAGE.has(ext) ? 'image' : VIDEO.has(ext) ? 'video' : null;
    if (!kind) return send(res, 415, { error: 'type' });
    if (Number(req.headers['content-length'] || 0) > MAX_UPLOAD) return send(res, 413, { error: 'size' });
    // Make the folder and write the bytes outside the lock (big videos), then register under it.
    const got = await withLock(key, () => load(key, url.searchParams.get('date'), { make: true }));
    if (!got) return send(res, 404, { error: 'campaign' });
    const part = join(REVIEW, got.folder, 'contents', `.${crypto.randomUUID()}.part`);
    const release = hold(got.folder);
    try {
      await pipeline(req, createWriteStream(part));
    } catch {
      release();
      await rm(part, { force: true });
      return; // client went away
    }
    release();
    return withLock(key, async () => {
      const cur = await load(key);
      const dir = join(REVIEW, cur.folder, 'contents');
      const stem = safeName(basename(url.searchParams.get('name'), extname(url.searchParams.get('name')))).slice(0, 50);
      let name = `${stem}${ext}`;
      for (let i = 2; existsSync(join(dir, name)) || cur.m.files.some((f) => f.name === name); i++) name = `${stem}-${i}${ext}`;
      // The folder is never renamed while bytes stream (see isBusy), so the part file is where we left it.
      await rename(part, join(dir, name));
      const { size } = await stat(join(dir, name));
      const taken = Number(url.searchParams.get('taken')) || Date.now();
      cur.m.files.push({ name, kind, size, taken, added: new Date().toISOString(), tag: '', caption: '', cover: false });
      // Keep capture order unless the owner has reordered by hand.
      if (!cur.m.manualOrder) cur.m.files.sort((a, z) => a.taken - z.taken);
      await save(cur.folder, cur.m);
      return send(res, 200, view(cur.folder, cur.m));
    });
  }
  return send(res, 404, { error: 'not found' });
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  if (!sameSite(req)) return send(res, 403, { error: 'host' });
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname.startsWith('/files/')) {
      if (!authorized(req, url)) return send(res, 401, { error: 'pin' });
      const file = inside(REVIEW, url.pathname.slice(7));
      if (!file || !existsSync(file) || !statSync(file).isFile()) return send(res, 404, { error: 'not found' });
      const release = hold(decodeURIComponent(url.pathname.slice(7)).split('/')[0]);
      res.on('close', release);
      return serveFile(res, file, req);
    }
    const rel = url.pathname === '/' ? 'index.html' : url.pathname;
    const file = inside(WEB, rel);
    if (!file || !existsSync(file) || !statSync(file).isFile()) return send(res, 404, { error: 'not found' });
    return serveFile(res, file, req);
  } catch (e) {
    console.error(req.method, url.pathname, e.message);
    if (!res.headersSent) send(res, [413, 415].includes(e.code) ? e.code : 500, { error: e.code ? 'request' : 'server' });
  }
});
// Phone videos can take minutes over Wi-Fi; Node's default 5-minute request timeout would cut them.
server.requestTimeout = 0;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  콘텐츠 서버가 켜졌어요. 이 창을 닫으면 꺼져요.\n`);
  console.log(`  PC에서:     http://localhost:${PORT}/#review`);
  for (const u of lanUrls()) console.log(`  휴대폰에서: ${u}/#review   (같은 Wi-Fi)`);
  console.log(`  PIN:        ${state.pin}`);
  console.log(`  저장 위치:  ${REVIEW}\n`);
  // Photos uploaded on the website (cloud) land in review/ while this window is open.
  const pull = () => syncCloud({ log: (m) => console.log(`  [클라우드] ${m}`), isBusy }).catch((e) => console.log(`  [클라우드] ${e.message}`));
  pull();
  setInterval(pull, 3 * 60_000);
});
