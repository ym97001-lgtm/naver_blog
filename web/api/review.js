// One shop's contents in the cloud: memo, photo list with captions, tags, cover and order.
// Stored as inbox/<key>/review.json; the files themselves sit under inbox/<key>/files/.
// The PC (scripts/review/sync.mjs) copies everything into blog/review/<date>_<shop>/.
import { requireUser, json, readBody } from './_lib/http.js';
import { KEY_RE, reviewPath, readJson, mutate, readLinks, del } from './_lib/blob.js';
import { MEMO_FIELDS, TAGS, missing } from '../js/review-doc.js';

const TAG_IDS = new Set(TAGS.map(([id]) => id));
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const clip = (v, n) => String(v ?? '').slice(0, n);
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** Only the campaign fields info.md needs; sent by the page on first save. */
function snapshot(c = {}) {
  const pick = ({ key, name, site, category, address, region, offer, reviewEnd, url, info }) => ({
    key, name, site, category, address, region, offer, reviewEnd, url,
    info: info ? { titleKeywords: info.titleKeywords, keywords: info.keywords, mission: info.mission } : null,
  });
  const out = JSON.parse(JSON.stringify(pick(c)));
  // A very long mission text is not worth refusing the save over: keep the rest.
  if (JSON.stringify(out).length > 20_000) out.info = null;
  if (JSON.stringify(out).length > 20_000) return { key: out.key, name: clip(out.name, 100), site: out.site, category: out.category };
  return out;
}

async function reply(res, m) {
  const live = m.files.filter((f) => !f.trashed);
  const links = await readLinks(live.flatMap((f) => [f.synced ? null : f.pathname, f.thumb].filter(Boolean)));
  const files = live.map((f) => ({ ...f, src: links[f.pathname] || null, thumbSrc: links[f.thumb] || null }));
  return json(res, 200, { cloud: true, manifest: { ...m, files }, missing: missing(m) });
}

function apply(m, b) {
  if (b.campaign && !m.campaign?.name) m.campaign = snapshot(b.campaign);
  if (isDate(b.date)) m.date = b.date;
  if (b.memo && typeof b.memo === 'object') for (const [id] of MEMO_FIELDS) if (id in b.memo) m.memo[id] = clip(b.memo[id], 3000);
  for (const a of Array.isArray(b.add) ? b.add.slice(0, 50) : []) {
    if (typeof a.pathname !== 'string' || !a.pathname.startsWith(`inbox/${m.key}/files/`) || m.files.some((f) => f.pathname === a.pathname)) continue;
    m.files.push({
      pathname: a.pathname, name: clip(a.name, 120), kind: a.kind === 'video' ? 'video' : 'image', size: Number(a.size) || 0,
      taken: Number(a.taken) || Date.now(), added: new Date().toISOString(), tag: '', caption: '', cover: false,
      thumb: typeof a.thumb === 'string' && a.thumb.startsWith(`inbox/${m.key}/thumbs/`) ? a.thumb : null,
    });
    if (!m.manualOrder) m.files.sort((x, y) => x.taken - y.taken);
  }
  for (const p of Array.isArray(b.files) ? b.files : []) {
    const f = m.files.find((x) => x.pathname === p.pathname);
    if (!f) continue;
    if ('caption' in p) f.caption = clip(p.caption, 300);
    if ('tag' in p) f.tag = TAG_IDS.has(p.tag) ? p.tag : '';
    if ('cover' in p) { if (p.cover) m.files.forEach((x) => { x.cover = false; }); f.cover = Boolean(p.cover); }
  }
  if (Array.isArray(b.order)) {
    const pos = new Map(b.order.map((n, i) => [n, i]));
    m.files.sort((x, y) => (pos.get(x.pathname) ?? 1e9) - (pos.get(y.pathname) ?? 1e9));
    m.manualOrder = true;
  }
}

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  const key = new URL(req.url, 'http://x').searchParams.get('key') || '';
  if (!KEY_RE.test(key)) return json(res, 400, { error: 'key' });
  const empty = () => ({ version: 1, key, date: '', status: 'collecting', campaign: null, memo: {}, files: [] });
  try {
    if (req.method === 'GET') return reply(res, (await readJson(reviewPath(key))) || empty());
    if (req.method !== 'POST') return json(res, 405, { error: 'method' });
    const b = await readBody(req);
    let gone = [];
    const m = await mutate(reviewPath(key), (cur) => {
      const next = structuredClone(cur || empty());
      apply(next, b);
      if (!next.date) next.date = today();
      gone = [];
      const f = typeof b.trash === 'string' && next.files.find((x) => x.pathname === b.trash && !x.trashed);
      if (f) {
        // Not on the PC yet: delete from the cloud. Already on the PC: the next sync moves it to trash/.
        if (!f.synced) gone = [f.pathname, f.thumb].filter(Boolean);
        f.trashed = true;
        f.cover = false;
      }
      next.updated = new Date().toISOString();
      return next;
    });
    if (gone.length) await del(gone);
    return reply(res, m);
  } catch (e) {
    console.error('review', key, e.message);
    return json(res, e.code === 413 ? 413 : e instanceof SyntaxError ? 400 : 500, { error: 'server' });
  }
}
