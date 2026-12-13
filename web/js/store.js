// My own records per campaign and my settings. Kept in this browser's localStorage:
// the site is static and campaign data is rebuilt on every sync.
const KEY = 'my-records-v1';
const SETTINGS_KEY = 'my-settings-v1';
// Cloud sync bookkeeping, per record: when it last changed here (ms) and which changes are
// not in the cloud yet. Merging per record means one device can never wipe another's edits.
const SYNC_KEY = 'my-sync-v1';
const saveListeners = new Set();
/** Called after any local change to records or settings (the cloud sync listens). */
export const onLocalSave = (fn) => saveListeners.add(fn);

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
const sync = (() => {
  const v = readJson(SYNC_KEY);
  return { at: v.at && typeof v.at === 'object' ? v.at : {}, dirty: Array.isArray(v.dirty) ? v.dirty : [], settingsAt: Number(v.settingsAt) || 0, settingsDirty: Boolean(v.settingsDirty) };
})();
const saveSync = () => localStorage.setItem(SYNC_KEY, JSON.stringify(sync));
function changed(keys, settings = false) {
  const now = Date.now();
  for (const k of keys) { sync.at[k] = now; if (!sync.dirty.includes(k)) sync.dirty.push(k); }
  if (settings) { sync.settingsAt = now; sync.settingsDirty = true; }
  saveSync();
  saveListeners.forEach((fn) => fn());
}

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
const won = (v) => (Number.isInteger(v) && v > 0 && v <= 10_000_000 ? v : undefined);
const PHONE = /^\s*\+?[0-9][0-9 -]{6,18}\s*$/;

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
    // The day the blog post went up: where it shows on the calendar and the 등록일 column.
    postedOn: DATE.test(r.postedOn || '') ? r.postedOn : undefined,
    submitted: r.submitted === true || undefined,
    hours: text(r.hours, 300),
    note: text(r.note, 1000),
    checks: Object.keys(checks).length ? checks : undefined,
    // Value of what I received, in won, when the offer text has no amount (or I know better).
    value: won(r.value),
    // What I paid on top at the visit (menus beyond the offer), so the saving can be net.
    extra: won(r.extra),
    // The shop's phone, typed once so booking can call or text it directly.
    phone: PHONE.test(r.phone || '') ? r.phone.trim() : undefined,
    // My corrections of the crawled text (typos, out-of-season menu names).
    nameFix: text(r.nameFix, 80),
    offerFix: text(r.offerFix, 300),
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
  changed([key]);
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

// Settings that belong to this device only (the PC address differs per network).
const DEVICE_ONLY = ['pcUrl'];
const shared = (st) => Object.fromEntries(Object.entries(st).filter(([k]) => !DEVICE_ONLY.includes(k)));

/** Changes not in the cloud yet: { records: {key: {at, rec|null}}, settings?: {at, value} }. */
export function pendingChanges() {
  const out = { records: {} };
  for (const k of sync.dirty) out.records[k] = { at: sync.at[k] || 0, rec: records[k] || null };
  if (sync.settingsDirty) out.settings = { at: sync.settingsAt, value: shared(getSettings()) };
  return out;
}

/** The cloud accepted these; forget them unless they changed again meanwhile. */
export function sent(p) {
  sync.dirty = sync.dirty.filter((k) => !p.records[k] || (sync.at[k] || 0) !== p.records[k].at);
  if (p.settings && sync.settingsAt === p.settings.at) sync.settingsDirty = false;
  saveSync();
}

/** Take what is newer in the cloud, record by record; mark what is newer here to send. */
export function mergeRemote(remote) {
  let touched = false;
  const rr = remote?.records || {};
  for (const [k, e] of Object.entries(rr)) {
    if (!e || !(e.at > (sync.at[k] || 0))) continue;
    const s2 = e.rec ? sanitize(e.rec) : {};
    if (Object.keys(s2).length) records[k] = s2; else delete records[k];
    sync.at[k] = e.at;
    sync.dirty = sync.dirty.filter((x) => x !== k);
    touched = true;
  }
  // Records the cloud has never seen (made before signing in) or older there: send them.
  for (const k of Object.keys(records)) {
    if (!rr[k] || rr[k].at < (sync.at[k] || 0)) {
      // Made before sync existed: stamp 1 so it beats "nothing" on other devices but loses to any real edit.
      sync.at[k] ||= 1;
      if (!sync.dirty.includes(k)) sync.dirty.push(k);
    }
  }
  const rs = remote?.settings;
  if (rs && rs.at > sync.settingsAt) {
    const mine = getSettings();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...rs.value, ...Object.fromEntries(DEVICE_ONLY.map((k) => [k, mine[k]])) }));
    sync.settingsAt = rs.at;
    sync.settingsDirty = false;
    touched = true;
  } else if (!rs || rs.at < sync.settingsAt) {
    if (localStorage.getItem(SETTINGS_KEY)) { sync.settingsAt ||= 1; sync.settingsDirty = true; }
  }
  if (touched) localStorage.setItem(KEY, JSON.stringify(records));
  saveSync();
  if (touched) notify(null);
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
  changed(Object.keys(clean));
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
  // A device-only change (the PC address) is not sent to the cloud.
  changed([], Object.keys(patch).some((k) => !DEVICE_ONLY.includes(k)));
}
