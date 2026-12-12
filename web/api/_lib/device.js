// Device link ("기기 연결"): lets the owner's phone and PC share records and contents before
// Naver login is set up. The first device to make a link owns it; every other device joins with
// the code shown there. Only a hash of the code is stored (sync/space.json); the code itself
// sits in an HttpOnly cookie on each joined device. 120 random bits, so it cannot be guessed.
import crypto from 'node:crypto';
import { readJson, writeJson } from './blob.js';
import { cookies, cookie } from './http.js';

const PATH = 'sync/space.json';
const COOKIE = 'gk';
const YEAR = 365 * 86_400;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

const hash = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');
export const normalize = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** 24 characters from a 32-letter alphabet = 120 bits. Shown as XXXX-XXXX-... */
export function newCode() {
  const bytes = crypto.randomBytes(24);
  return [...bytes].map((b) => ALPHABET[b & 31]).join('');
}
export const pretty = (code) => code.match(/.{1,4}/g).join('-');

let cached = { at: 0, space: undefined };
export async function space({ fresh = false } = {}) {
  if (!fresh && cached.space !== undefined && Date.now() - cached.at < 20_000) return cached.space;
  const s = await readJson(PATH);
  cached = { at: Date.now(), space: s };
  return s;
}
const forget = () => { cached = { at: 0, space: undefined }; };

export function matches(s, code) {
  if (!s?.hash || !code) return false;
  const a = Buffer.from(hash(normalize(code)));
  const b = Buffer.from(s.hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Is this request from a linked device? */
export async function linked(req) {
  const code = cookies(req)[COOKIE];
  if (!code) return false;
  try {
    return matches(await space(), code);
  } catch {
    return false;
  }
}

export const linkCookie = (code) => cookie(COOKIE, normalize(code), YEAR);
export const unlinkCookie = () => cookie(COOKIE, '', 0);

/** Creates the link; null when one already exists. */
export async function create() {
  const code = newCode();
  try {
    await writeJson(PATH, { hash: hash(code), created: new Date().toISOString() }, null, { createOnly: true });
  } catch {
    forget();
    return null;
  }
  forget();
  return code;
}

/** New code; the old one stops working on every device. */
export async function rotate() {
  const code = newCode();
  const cur = await space({ fresh: true });
  await writeJson(PATH, { hash: hash(code), created: cur?.created || new Date().toISOString(), rotated: new Date().toISOString() });
  forget();
  return code;
}
