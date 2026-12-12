// My own records per campaign and my settings. Kept in this browser's localStorage:
// the site is static and campaign data is rebuilt on every sync.
const KEY = 'my-records-v1';
const SETTINGS_KEY = 'my-settings-v1';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const CHECK_KEYS = ['photos', 'video', 'map', 'keywords', 'chars', 'disclosure'];

function readJson(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

let records = readJson(KEY);
const listeners = new Set();

export const getRec = (key) => records[key] || {};
export const allRecs = () => records;
export const onRecChange = (fn) => listeners.add(fn);
const notify = (key, quiet = false) => listeners.forEach((fn) => fn(key, quiet));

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

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined);

/** Keep only fields with the right shape; used for every write and for backups. */
function sanitize(r) {
  if (!r || typeof r !== 'object') return {};
  const checks = {};
  if (r.checks && typeof r.checks === 'object') for (const k of CHECK_KEYS) if (r.checks[k] === true) checks[k] = true;
  const out = {
    visit: DATE.test(r.visit || '') ? r.visit : undefined,
    time: TIME.test(r.time || '') ? r.time : undefined,
    reserved: r.reserved === true || undefined,
    visited: r.visited === true || undefined,
    postUrl: r.postUrl ? cleanUrl(r.postUrl) || undefined : undefined,
    submitted: r.submitted === true || undefined,
    hours: text(r.hours, 300),
    note: text(r.note, 1000),
    checks: Object.keys(checks).length ? checks : undefined,
    // Value of what I received, in won, when the offer text has no amount (or I know better).
    value: Number.isInteger(r.value) && r.value > 0 && r.value <= 10_000_000 ? r.value : undefined,
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/** quiet: the change shows nowhere in the open sheet (memo text), so it is not redrawn. */
export function setRec(key, patch, { quiet = false } = {}) {
  const next = sanitize({ ...getRec(key), ...patch });
  if (Object.keys(next).length) records[key] = next;
  else delete records[key];
  localStorage.setItem(KEY, JSON.stringify(records));
  notify(key, quiet);
}

export function toggleCheck(key, name) {
  const checks = { ...(getRec(key).checks || {}) };
  checks[name] = !checks[name];
  setRec(key, { checks });
}

export function exportRecs() {
  return JSON.stringify({ version: 2, savedAt: new Date().toISOString(), records, settings: getSettings() }, null, 1);
}

export function importRecs(raw) {
  const v = JSON.parse(raw);
  const incoming = v && v.records;
  if (!incoming || typeof incoming !== 'object') throw new Error('형식이 달라요');
  const clean = {};
  for (const [k, r] of Object.entries(incoming)) {
    const s = sanitize(r);
    if (Object.keys(s).length) clean[k] = s;
  }
  records = { ...records, ...clean };
  localStorage.setItem(KEY, JSON.stringify(records));
  if (v.settings) saveSettings(v.settings);
  notify(null);
  return Object.keys(clean).length;
}

// ---------- settings (name in the booking message, party size) ----------
const DEFAULTS = { name: '공뚜니', party: 2, pcUrl: '' };
// The PC contents server lives on the home network: plain http and a private address.
const pcUrl = (v) => {
  const t = String(v || '').trim().replace(/\/+$/, '');
  if (!t) return '';
  const u = /^https?:\/\//i.test(t) ? t : `http://${t}`;
  return /^https?:\/\/[\w.-]+(:\d{1,5})?$/.test(u) ? u : '';
};

export function getSettings() {
  const s = readJson(SETTINGS_KEY);
  return {
    name: text(s.name, 20) || DEFAULTS.name,
    party: Number.isInteger(s.party) && s.party > 0 && s.party < 20 ? s.party : DEFAULTS.party,
    pcUrl: pcUrl(s.pcUrl),
    // Platforms I asked to connect next (names from the platform catalog).
    want: Array.isArray(s.want) ? s.want.filter((x) => typeof x === 'string').slice(0, 100) : [],
  };
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  next.party = Number(next.party);
  next.pcUrl = pcUrl(next.pcUrl);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}
