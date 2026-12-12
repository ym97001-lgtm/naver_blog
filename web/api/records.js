// My records (visit dates, memos, amounts) and shared settings, so the phone and the PC see the same.
// Stored per record with the time it last changed; a newer change wins record by record, so
// a device that was offline or a tab left open cannot wipe edits made elsewhere.
import { requireUser, json, readBody } from './_lib/http.js';
import { mutate, readJson } from './_lib/blob.js';

const PATH = 'state/records.json';
const KEY = /^[a-z]+-[0-9A-Za-z_-]{1,40}$/;
const isEntry = (e) => e && Number.isFinite(e.at) && e.at >= 0 && e.at <= Date.now() + 86_400_000 && (e.rec === null || (typeof e.rec === 'object' && !Array.isArray(e.rec)));

export default async function handler(req, res) {
  if (!(await requireUser(req, res))) return;
  try {
    if (req.method === 'GET') return json(res, 200, (await readJson(PATH)) || { records: {}, settings: null });
    if (req.method !== 'PUT') return json(res, 405, { error: 'method' });
    const b = await readBody(req, 2_000_000);
    const incoming = Object.entries(b.records && typeof b.records === 'object' ? b.records : {}).filter(([k, e]) => KEY.test(k) && isEntry(e));
    const settings = b.settings && Number.isFinite(b.settings.at) && b.settings.value && typeof b.settings.value === 'object' ? b.settings : null;
    if (incoming.length > 3000) return json(res, 413, { error: 'size' });
    await mutate(PATH, (cur) => {
      const doc = cur || { records: {}, settings: null };
      let dirty = false;
      for (const [k, e] of incoming) {
        if (doc.records[k] && doc.records[k].at >= e.at) continue;
        doc.records[k] = { at: e.at, rec: e.rec };
        dirty = true;
      }
      if (settings && !(doc.settings && doc.settings.at >= settings.at)) { doc.settings = { at: settings.at, value: settings.value }; dirty = true; }
      return dirty ? doc : null;
    });
    return json(res, 200, { ok: true });
  } catch (e) {
    console.error('records', e.message);
    return json(res, e.code === 413 ? 413 : e instanceof SyntaxError ? 400 : 500, { error: 'server' });
  }
}
