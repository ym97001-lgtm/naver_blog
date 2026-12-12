// My own records per campaign (visit date, my post link). Kept in this browser's
// localStorage: the site is static and campaign data is rebuilt on every sync.
const KEY = 'my-records-v1';

function readAll() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

let records = readAll();
const listeners = new Set();

export const getRec = (key) => records[key] || {};
export const allRecs = () => records;

export function setRec(key, patch) {
  const next = { ...getRec(key), ...patch };
  for (const k of Object.keys(next)) if (next[k] === '' || next[k] == null) delete next[k];
  if (Object.keys(next).length) records[key] = next;
  else delete records[key];
  localStorage.setItem(KEY, JSON.stringify(records));
  listeners.forEach((fn) => fn(key));
}

export const onRecChange = (fn) => listeners.add(fn);

/** Only http(s) links are accepted as "my post". */
export function cleanUrl(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

export function exportRecs() {
  return JSON.stringify({ version: 1, savedAt: new Date().toISOString(), records }, null, 1);
}

export function importRecs(text) {
  const v = JSON.parse(text);
  const incoming = v && v.records;
  if (!incoming || typeof incoming !== 'object') throw new Error('형식이 달라요');
  const clean = {};
  for (const [k, r] of Object.entries(incoming)) {
    if (!r || typeof r !== 'object') continue;
    const visit = /^\d{4}-\d{2}-\d{2}$/.test(r.visit || '') ? r.visit : undefined;
    const postUrl = r.postUrl ? cleanUrl(r.postUrl) || undefined : undefined;
    if (visit || postUrl) clean[k] = { ...(visit && { visit }), ...(postUrl && { postUrl }) };
  }
  records = { ...records, ...clean };
  localStorage.setItem(KEY, JSON.stringify(records));
  listeners.forEach((fn) => fn(null));
  return Object.keys(clean).length;
}
