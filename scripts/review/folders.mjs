// Disk layout of blog/review/, shared by the PC contents server and the cloud sync:
//   review/<YYYY-MM-DD>_<가게명>/{contents/, trash/, review.json, info.md, memo.md}
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { infoMd, memoMd, missing } from '../../web/js/review-doc.js';

export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const WEB = join(ROOT, 'web');
export const REVIEW = join(ROOT, 'review');
mkdirSync(REVIEW, { recursive: true });

// ---------- campaigns ----------
let campCache = { mtime: 0, map: new Map() };
export function campaign(key) {
  const file = join(WEB, 'data', 'campaigns.json');
  const mtime = existsSync(file) ? statSync(file).mtimeMs : 0;
  if (mtime !== campCache.mtime) {
    const list = mtime ? JSON.parse(readFileSync(file, 'utf8')).campaigns : [];
    campCache = { mtime, map: new Map(list.map((c) => [c.key, c])) };
  }
  return campCache.map.get(key);
}
// What info.md needs, kept in the folder so it still works after the campaign leaves the data.
export const snapshot = (c) => ({
  key: c.key, name: c.name, site: c.site, category: c.category, address: c.address, region: c.region,
  offer: c.offer, reviewEnd: c.reviewEnd, url: c.url, info: c.info ? { titleKeywords: c.info.titleKeywords, keywords: c.info.keywords, mission: c.info.mission } : null,
});

// ---------- folders ----------
export const safeName = (s) => String(s).replace(/[\\/:*?"<>|\x00-\x1f]+/g, '').replace(/\s+/g, '').replace(/[. ]+$/, '').slice(0, 60) || '가게';
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
export const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** key -> folder name, rebuilt from each review folder's review.json so hand-renamed folders still resolve. */
export function index() {
  const map = new Map();
  for (const d of readdirSync(REVIEW, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const f = join(REVIEW, d.name, 'review.json');
    if (!existsSync(f)) continue;
    try { map.set(JSON.parse(readFileSync(f, 'utf8')).key, d.name); } catch { /* broken manifest: skip, do not crash the list */ }
  }
  return map;
}
export const read = (folder) => JSON.parse(readFileSync(join(REVIEW, folder, 'review.json'), 'utf8'));

export function freeFolder(date, name, key) {
  const base = `${date}_${safeName(name)}`;
  for (let i = 1; ; i++) {
    const n = i === 1 ? base : `${base}_${i}`;
    const f = join(REVIEW, n, 'review.json');
    if (!existsSync(join(REVIEW, n)) || (existsSync(f) && JSON.parse(readFileSync(f, 'utf8')).key === key)) return n;
  }
}

export async function save(folder, m) {
  m.updated = new Date().toISOString();
  const dir = join(REVIEW, folder);
  await writeFile(join(dir, 'review.json'), JSON.stringify(m, null, 1));
  await writeFile(join(dir, 'memo.md'), memoMd(m));
  // Once /post has started (status drafted/published) info.md belongs to /post: research fills go there.
  if (!m.status || m.status === 'collecting') await writeFile(join(dir, 'info.md'), infoMd(m));
}

/** fallback: the campaign snapshot the cloud kept, for a campaign no longer in the local data. */
export function create(key, date, fallback = null) {
  const found = campaign(key);
  const c = found ? snapshot(found) : fallback?.name ? fallback : null;
  if (!c) return null;
  const d = isDate(date) ? date : today();
  const folder = freeFolder(d, c.name, key);
  mkdirSync(join(REVIEW, folder, 'contents'), { recursive: true });
  const m = { version: 1, key, date: d, time: '', created: new Date().toISOString(), status: 'collecting', campaign: c, memo: {}, files: [] };
  return { folder, m };
}

// One writer per campaign at a time: uploads and memo saves both rewrite review.json.
export const locks = new Map();
export function withLock(key, fn) {
  const run = (locks.get(key) || Promise.resolve()).then(fn);
  locks.set(key, run.catch(() => {}));
  return run;
}

export async function load(key, date, { make = false, campaign: fallback = null } = {}) {
  const folder = index().get(key);
  if (folder) return { folder, m: read(folder) };
  if (!make) return null;
  const made = create(key, date, fallback);
  if (made) await save(made.folder, made.m);
  return made;
}

export const view = (folder, m) => ({ folder, path: `review/${folder}`, manifest: m, missing: missing(m) });

