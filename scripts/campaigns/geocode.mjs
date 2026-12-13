// Address → map position for every campaign, cached in analysis/campaigns/geo.json.
// Uses OpenStreetMap Nominatim (free, no key; their policy allows 1 request a second).
// A road address usually finds the building; a lot number (지번) often only finds the
// neighbourhood, so each result keeps `exact` and the map shows a pin only when it is exact.
//   node scripts/campaigns/geocode.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const file = join(root, 'analysis', 'campaigns', 'geo.json');
const data = join(root, 'web', 'data', 'campaigns.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXACT = new Set(['building', 'house', 'shop', 'amenity', 'office', 'leisure', 'tourism', 'craft', 'house_number']);

/** "서울 강남구 삼성로104길 12 (삼성동, 윤빈빌딩) B1층" → "서울 강남구 삼성로104길 12" */
export function cleanAddress(a) {
  const t = String(a || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const m = t.match(/^(.*?(?:로|길|동|가|리)\s*\d+(?:-\d+)?)(?=\s|$|,)/);
  return (m ? m[1] : t).trim();
}

async function look(q) {
  const u = new URL('https://nominatim.openstreetmap.org/search');
  u.search = new URLSearchParams({ q, format: 'jsonv2', limit: '1', countrycodes: 'kr' });
  const r = await fetch(u, { headers: { 'User-Agent': 'campaign-dashboard/1.0 (personal use)' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const [hit] = await r.json();
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon), exact: EXACT.has(hit.addresstype) || EXACT.has(hit.category) } : null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cache = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const { campaigns } = JSON.parse(readFileSync(data, 'utf8'));
  const todo = [...new Set(campaigns.map((c) => cleanAddress(c.address)).filter(Boolean))].filter((a) => !(a in cache));
  let n = 0;
  for (const a of todo) {
    try {
      // Without the city prefix as a second try: OSM sometimes lacks "특별시" forms.
      cache[a] = (await look(a)) || (await sleep(1100), await look(a.replace(/^서울(특별시)?\s*/, ''))) || null;
      n++;
    } catch (e) {
      console.log(`실패 ${a}: ${e.message}`);
    }
    await sleep(1100);
    if (n % 20 === 0) writeFileSync(file, JSON.stringify(cache, null, 1));
  }
  writeFileSync(file, JSON.stringify(cache, null, 1));
  const vals = Object.values(cache);
  console.log(`주소 ${vals.length}개: 정확 ${vals.filter((v) => v?.exact).length}, 대략 ${vals.filter((v) => v && !v.exact).length}, 못 찾음 ${vals.filter((v) => !v).length}`);
}
