// Cloud → PC: copies what I uploaded on the website (private Blob store, inbox/<key>/) into
//   blog/review/<YYYY-MM-DD>_<가게명>/contents/
// merges memos, captions, tags, cover and order into review.json (and info.md, memo.md),
// then deletes the copied originals from the cloud so the free 1 GB never fills up.
// Small previews (thumbs/) and the cloud review.json stay so the website keeps showing them.
// Run: node scripts/review/sync.mjs   (the PC contents server also runs it every 3 minutes)
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { join, extname, basename } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { WEB, REVIEW, safeName, isDate, freeFolder, save, withLock, load } from './folders.mjs';

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.gif']);

/** The read-write token from the environment or web/.env.local (written by `vercel env pull`). */
function token() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN;
  const file = join(WEB, '.env.local');
  if (!existsSync(file)) return '';
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith('BLOB_READ_WRITE_TOKEN='));
  return line ? line.slice(line.indexOf('=') + 1).replace(/^"|"$/g, '') : '';
}

let sdk = null;
const blobSdk = async () => (sdk ||= await import(pathToFileURL(join(WEB, 'node_modules/@vercel/blob/dist/index.js')).href));

async function readTagged(b, t, pathname) {
  const r = await b.get(pathname, { access: 'private', token: t, useCache: false });
  return r && r.statusCode === 200 ? { data: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag.replace(/^W\//, '') } : { data: null, etag: null }; // weak tag -> plain
}
const readCloud = async (b, t, pathname) => (await readTagged(b, t, pathname)).data;

/** Original file name, made safe and unique inside contents/. */
function localName(dir, f, taken) {
  const ext = (extname(f.name) || extname(f.pathname)).toLowerCase() || (f.kind === 'video' ? '.mp4' : '.jpg');
  const stem = safeName(basename(f.name || 'file', extname(f.name || ''))).slice(0, 50) || 'file';
  let name = `${stem}${ext}`;
  for (let i = 2; existsSync(join(dir, name)) || taken.has(name); i++) name = `${stem}-${i}${ext}`;
  return name;
}

const INCOMING = join(REVIEW, '.incoming');
const ORPHAN_AGE = 24 * 3600_000;

/** Download one cloud original to review/.incoming/ (no lock held: a big video must not block PC-server saves). */
async function fetchFile(b, t, f) {
  const r = await b.get(f.pathname, { access: 'private', token: t, useCache: false });
  if (!r || r.statusCode !== 200) return null;
  mkdirSync(INCOMING, { recursive: true });
  const tmp = join(INCOMING, `${randomUUID()}.part`);
  await pipeline(Readable.fromWeb(r.stream), createWriteStream(tmp));
  return { f, tmp };
}

/**
 * Bring the website's edits into the PC copy. Only what changed on the website since the last
 * pass is taken (m.cloudLast), so an edit made on the PC meanwhile is not undone.
 */
async function applyCloudEdits(cloud, m, folder, isBusy) {
  const last = m.cloudLast || { date: '', memo: {} };
  if (isDate(cloud.date) && cloud.date !== last.date && cloud.date !== m.date && !isBusy(folder)) {
    const next = freeFolder(cloud.date, m.campaign.name, cloud.key);
    try { await rename(join(REVIEW, folder), join(REVIEW, next)); folder = next; m.date = cloud.date; } catch { /* folder in use; next round */ }
  }
  for (const [k, v] of Object.entries(cloud.memo || {})) if (v !== (last.memo[k] ?? '')) m.memo[k] = v;
  // A rename that could not happen (folder busy) keeps the old date here, so it is tried again.
  m.cloudLast = { date: m.date === cloud.date ? cloud.date : last.date, memo: { ...cloud.memo } };
  for (const f of cloud.files) {
    const local = f.localName && m.files.find((x) => x.name === f.localName);
    if (local && !f.trashed) Object.assign(local, { tag: f.tag, caption: f.caption, cover: f.cover });
  }
  return folder;
}

async function syncOne(b, t, metaPath, log, isBusy) {
  const cloud = await readCloud(b, t, metaPath);
  if (!cloud?.key) return { n: 0, cloud };
  const peek = await load(cloud.key, cloud.date);
  const here = new Map((peek?.m.files || []).filter((f) => f.cloud).map((f) => [f.cloud, f.name]));
  const pending = cloud.files.filter((f) => !f.synced && !f.trashed);
  const changed = !peek || peek.m.cloudSeen !== cloud.updated;
  const trashMoves = cloud.files.some((f) => f.trashed && f.localName && peek?.m.files.some((x) => x.name === f.localName && !x.trashed));
  if (!changed && !pending.length && !trashMoves) return { n: 0, cloud };

  // A previous pass may have copied a file but failed to mark it in the cloud: do not copy it twice.
  const got = [];
  try {
    for (const f of pending) if (!here.has(f.pathname)) { const d = await fetchFile(b, t, f); if (d) got.push(d); }
    const copied = await withLock(cloud.key, async () => {
      const made = await load(cloud.key, cloud.date, { make: true, campaign: cloud.campaign });
      if (!made) { log(`건너뜀: ${cloud.key} (캠페인 정보 없음)`); return null; }
      let { folder, m } = made;
      if (changed) folder = await applyCloudEdits(cloud, m, folder, isBusy);
      const dir = join(REVIEW, folder, 'contents');
      mkdirSync(dir, { recursive: true });
      const names = new Set(m.files.map((x) => x.name));
      const out = pending.filter((f) => here.has(f.pathname)).map((f) => ({ pathname: f.pathname, localName: here.get(f.pathname) }));
      for (const { f, tmp } of got) {
        const name = localName(dir, f, names);
        names.add(name);
        await rename(tmp, join(dir, name));
        const { size } = await stat(join(dir, name));
        m.files.push({ name, kind: IMAGE.has(extname(name)) || f.kind === 'image' ? 'image' : 'video', size, taken: f.taken, added: f.added, tag: f.tag, caption: f.caption, cover: f.cover, cloud: f.pathname });
        out.push({ pathname: f.pathname, localName: name });
      }
      for (const f of cloud.files.filter((x) => x.trashed && x.localName)) {
        const local = m.files.find((x) => x.name === f.localName && !x.trashed);
        if (!local) continue;
        mkdirSync(join(REVIEW, folder, 'trash'), { recursive: true });
        try {
          await rename(join(dir, local.name), join(REVIEW, folder, 'trash', local.name));
          local.trashed = true;
          local.cover = false;
        } catch { /* file in use (being played on the PC): try again next pass */ }
      }
      if (changed) {
        // Website order wins for everything that came through the cloud.
        const pos = new Map(cloud.files.map((f, i) => [f.localName || out.find((c) => c.pathname === f.pathname)?.localName, i]));
        m.files.sort((x, y) => (pos.get(x.name) ?? 1e6 + x.taken / 1e13) - (pos.get(y.name) ?? 1e6 + y.taken / 1e13));
      }
      m.cloudSeen = cloud.updated;
      await save(folder, m);
      return { folder, out };
    });
    if (!copied?.out.length) return { n: 0, cloud };
    const { folder, out } = copied;
    // Mark what the PC now holds. The write only lands if the phone did not save in between;
    // otherwise re-read and mark again, so an edit made meanwhile is kept.
    for (let i = 0; ; i++) {
      const { data, etag } = await readTagged(b, t, metaPath);
      const fresh = data || cloud;
      for (const c of out) {
        const f = fresh.files.find((x) => x.pathname === c.pathname);
        if (f) Object.assign(f, { synced: true, localName: c.localName });
      }
      fresh.pcFolder = folder;
      try {
        await b.put(metaPath, JSON.stringify(fresh), { access: 'private', token: t, allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : {}) });
        break;
      } catch (e) {
        if (!(e instanceof b.BlobPreconditionFailedError) || i >= 4) throw e;
      }
    }
    await b.del(out.map((c) => c.pathname), { token: t });
    if (got.length) log(`${folder}: ${got.length}개 받음`);
    return { n: got.length, cloud };
  } finally {
    for (const { tmp } of got) await rm(tmp, { force: true }); // only what was not moved in
  }
}

/** Uploads the page never recorded (connection dropped before saving): delete after a day. */
async function dropOrphans(b, t, blobs, manifests, log) {
  const used = new Set(manifests.flatMap((m) => m.files.flatMap((f) => [f.pathname, f.thumb]).filter(Boolean)));
  const old = blobs.filter((x) => /^inbox\/[^/]+\/(files|thumbs)\//.test(x.pathname) && !used.has(x.pathname) && Date.now() - new Date(x.uploadedAt).getTime() > ORPHAN_AGE);
  if (!old.length) return;
  await b.del(old.map((x) => x.pathname), { token: t });
  log(`기록 없이 남은 업로드 ${old.length}개를 지웠어요`);
}

let running = false;
/** One pass over every shop in the cloud. Returns how many files were copied. */
export async function syncCloud({ log = console.log, isBusy = () => false } = {}) {
  const t = token();
  if (!t || running) return 0;
  running = true;
  try {
    const b = await blobSdk();
    const blobs = [];
    let cursor;
    do {
      const page = await b.list({ prefix: 'inbox/', cursor, limit: 1000, token: t });
      blobs.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    const metas = blobs.filter((x) => x.pathname.endsWith('/review.json')).map((x) => x.pathname);
    let n = 0;
    let ok = true;
    const manifests = [];
    for (const p of metas) {
      try {
        const r = await syncOne(b, t, p, log, isBusy);
        n += r.n;
        if (r.cloud) manifests.push(r.cloud); else ok = false;
      } catch (e) { ok = false; log(`동기화 실패 ${p}: ${e.message}`); }
    }
    // Only when every manifest was read, or a file could look unused when it is not.
    if (ok) await dropOrphans(b, t, blobs, manifests, log);
    return n;
  } finally {
    running = false;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  syncCloud().then((n) => console.log(n ? `완료: ${n}개 파일을 review/ 로 옮겼어요.` : '새로 받을 파일이 없어요.'))
    .catch((e) => { console.error(e.message); process.exitCode = 1; });
}
