// Every shop with contents in the cloud, with counts for the shop picker.
import { requireUser, json } from './_lib/http.js';
import { listAll, readJson } from './_lib/blob.js';
import { missing } from '../js/review-doc.js';

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  try {
    const metas = (await listAll('inbox/')).filter((b) => b.pathname.endsWith('/review.json'));
    const out = await Promise.all(metas.map(async (b) => {
      const m = await readJson(b.pathname);
      if (!m) return null;
      const live = m.files.filter((f) => !f.trashed);
      return { key: m.key, date: m.date, status: m.status, photos: live.filter((f) => f.kind === 'image').length, videos: live.filter((f) => f.kind === 'video').length, missing: missing(m) };
    }));
    return json(res, 200, out.filter(Boolean));
  } catch (e) {
    console.error('reviews', e.message);
    return json(res, 500, { error: 'server' });
  }
}
