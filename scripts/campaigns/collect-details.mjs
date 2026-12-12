// Reads the public campaign pages of 강남맛집 and 리뷰플레이스 for every campaign in the raw
// files and saves visit rules, mission and keywords to analysis/campaigns/details-<site>.json.
// Pages already fetched are kept, so a rerun only reads new campaigns. Throttled to be polite.
//   node scripts/campaigns/collect-details.mjs [--all]   (--all refetches everything)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlToLines, parseGangnam, parseReviewplace } from './details-parse.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'analysis', 'campaigns');
const refetch = process.argv.includes('--all');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SITES = [
  { id: 'gangnam', url: (id) => `https://xn--939au0g4vj8sq.net/cp/?id=${id}`, parse: parseGangnam,
    place: (html) => (html.match(/href="(https:\/\/naver\.me\/[^"]+)"/) || [])[1] || null },
  { id: 'reviewplace', url: (id) => `https://www.reviewplace.co.kr/pr/?id=${id}`, parse: parseReviewplace,
    place: () => null },
];

for (const site of SITES) {
  const rawFile = join(dir, `${site.id}-raw.json`);
  if (!existsSync(rawFile)) continue;
  const raw = JSON.parse(readFileSync(rawFile, 'utf8'));
  const idIdx = raw.fields.indexOf('id');
  const stIdx = raw.fields.indexOf('status');
  const outFile = join(dir, `details-${site.id}.json`);
  const out = existsSync(outFile) && !refetch ? JSON.parse(readFileSync(outFile, 'utf8')) : {};
  // Selected campaigns first: those are the ones being visited.
  const ids = raw.rows
    .sort((a, b) => (a[stIdx] === 'sel' ? -1 : 0) - (b[stIdx] === 'sel' ? -1 : 0))
    .map((r) => String(r[idIdx]))
    .filter((id) => !out[id]);
  let n = 0;
  for (const id of ids) {
    try {
      const res = await fetch(site.url(id), { headers: { 'User-Agent': 'Mozilla/5.0' } });
      // An error page would parse as "no rules" and be cached forever; retry next run instead.
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      out[id] = { ...site.parse(htmlToLines(html)), placeUrl: site.place(html), fetched: new Date().toISOString().slice(0, 10) };
      n++;
    } catch (e) {
      console.error(site.id, id, String(e));
    }
    if (n % 10 === 0) writeFileSync(outFile, JSON.stringify(out));
    await sleep(700);
  }
  writeFileSync(outFile, JSON.stringify(out));
  console.log(site.id, 'new', n, 'total', Object.keys(out).length);
}
