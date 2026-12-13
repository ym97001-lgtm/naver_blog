// Turns analysis/campaigns/<site>-raw.json into web/data/campaigns.json for the dashboard.
// Usage: node scripts/campaigns/build-data.mjs
import { cleanAddress } from './geocode.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const rawDir = join(root, 'analysis/campaigns');
const outFile = join(root, 'web/data/campaigns.json');

const SITES = [
  { id: 'gangnam', name: '강남맛집', short: '강맛', url: 'https://xn--939au0g4vj8sq.net',
    myPage: 'https://xn--939au0g4vj8sq.net/mypage/index.php',
    campaignUrl: (id) => `https://xn--939au0g4vj8sq.net/cp/?id=${id}` },
  { id: 'reviewplace', name: '리뷰플레이스', short: '리플', url: 'https://www.reviewplace.co.kr',
    myPage: 'https://www.reviewplace.co.kr/my/cmp_req.php',
    campaignUrl: (id) => `https://www.reviewplace.co.kr/pr/?id=${id}` },
  { id: 'reviewnote', name: '리뷰노트', short: '리노', url: 'https://www.reviewnote.co.kr',
    myPage: 'https://www.reviewnote.co.kr/users/my_campaign',
    campaignUrl: (id) => `https://www.reviewnote.co.kr/campaigns/${id}` },
];

const STATUS = { ask: 'applied', sel: 'selected', norv: 'selected', rev: 'reviewed', end: 'ended' };

// Keyword → category; order matters (first match wins). Drives the card icon.
const CATEGORIES = [
  ['beauty', /헤드스파|마사지|아크제닉|펌|컬러|커트|뷰테라|철학관|사주/],
  ['activity', /원데이클래스|어드벤쳐|팔찌|주얼리/],
  ['seafood', /회|횟집|스시|초밥|참치|방어|사시미|조개|수산|오징어|쭈꾸미|과메기|게장|꽃게|빠에야|뽈뽀/],
  ['meat', /갈비|고기|한우|곱창|막창|삼겹|닭갈비|뒷고기|차돌|숯불|양꼬치|족발|보쌈|등갈비|참숯|닭발|돈까스|카츠|양곱창|스테이크/],
  ['noodle', /국수|칼국수|냉면|면옥|쌀국수|파스타|라면|훠궈|샤브/],
  ['cafe', /커피|카페|음료|디저트|베이글|케이크|타르트|마카롱|빙수|푸딩|스콘|붕어빵|고로케|한과|컵케이크/],
  ['bar', /와인|칵테일|하이볼|사케|맥주|포차|주류|술|바\b|와인바/],
];

function categorize(text) {
  for (const [cat, re] of CATEGORIES) if (re.test(text)) return cat;
  return 'meal';
}

// "MM.DD" → "YYYY-MM-DD". Months far behind the collection month roll into next year.
function toDate(md, collected) {
  if (!md) return null;
  const m = md.trim().match(/^(\d{1,2})\.(\d{1,2})/);
  if (!m) return null;
  const [cy, cm] = collected.split('-').map(Number);
  const month = Number(m[1]);
  const year = month < cm - 5 ? cy + 1 : month > cm + 6 ? cy - 1 : cy;
  return `${year}-${String(month).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
}

function range(text, collected) {
  if (!text) return [null, null];
  const [a, b] = text.split('~');
  return [toDate(a, collected), toDate(b, collected)];
}

function dayBefore(iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Up to 4 campaign photo URLs per id, from collect-photos.js (optional file).
function loadPhotos(siteId) {
  const file = join(rawDir, `photos-${siteId}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

// Visit rules, mission and keywords from collect-details.mjs (optional file).
function loadDetails(siteId) {
  const file = join(rawDir, `details-${siteId}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

// Map positions from geocode.mjs, keyed by the cleaned address (optional file).
const geo = existsSync(join(rawDir, 'geo.json')) ? JSON.parse(readFileSync(join(rawDir, 'geo.json'), 'utf8')) : {};
// What Claude found out about each shop (menus seen in the campaign photos, hours, closed days),
// keyed by campaign key (optional file, written by hand or by a task; never by the browser).
const notes = existsSync(join(rawDir, 'shop-notes.json')) ? JSON.parse(readFileSync(join(rawDir, 'shop-notes.json'), 'utf8')) : {};

function normalize(site, raw) {
  const photos = loadPhotos(site.id);
  const details = loadDetails(site.id);
  return raw.rows.map((row) => {
    const r = Object.fromEntries(raw.fields.map((f, i) => [f, row[i]]));
    const m = r.title.match(/^\[([^\]]+)\]\s*(.+)$/) || [null, '', r.title];
    const [applyStart, applyEnd] = range(r.apply, raw.collected);
    const [reviewStart, reviewEnd] = range(r.review, raw.collected);
    return {
      key: `${site.id}-${r.id}`,
      site: site.id,
      url: site.campaignUrl(r.id),
      status: STATUS[r.status] || 'applied',
      region: m[1].replace(/^서울\s*/, '').replace(/(.{2,})구$/, '$1') || null,
      name: m[2].trim(),
      offer: r.offer,
      category: categorize(`${m[2]} ${r.offer}`),
      applyStart,
      applyEnd,
      announce: toDate(r.announce, raw.collected) || dayBefore(reviewStart),
      reviewStart,
      reviewEnd,
      resultDate: toDate(r.result, raw.collected),
      address: r.addr || null,
      // Some sites give coordinates; otherwise geocode.mjs found them from the address.
      ...position(r),
      photos: (photos[r.id] || []).slice(0, 4),
      info: details[r.id] ? (({ fetched, ...d }) => d)(details[r.id]) : null,
      shop: notes[`${site.id}-${r.id}`] || null,
    };
  });
}

function position(r) {
  if (r.lat != null && r.lng != null) return { lat: r.lat, lng: r.lng, geoExact: true };
  const g = r.addr ? geo[cleanAddress(r.addr)] : null;
  return g ? { lat: g.lat, lng: g.lng, geoExact: g.exact } : { lat: null, lng: null, geoExact: false };
}

const campaigns = [];
let updatedAt = null;
for (const site of SITES) {
  const file = join(rawDir, `${site.id}-raw.json`);
  if (!existsSync(file)) continue;
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  campaigns.push(...normalize(site, raw));
  if (!updatedAt || raw.collected > updatedAt) updatedAt = raw.collected;
}

const sites = SITES.map(({ campaignUrl, ...s }) => s);
mkdirSync(dirname(outFile), { recursive: true });
// My blog in numbers for the 마이 page: posts from the last crawl (scripts/analyze), and
// neighbours/visitors when a task has written analysis/blog-stats.json (optional).
function blogStats() {
  const list = join(root, 'analysis', 'posts-list.json');
  const extra = join(root, 'analysis', 'blog-stats.json');
  const posts = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : [];
  const more = existsSync(extra) ? JSON.parse(readFileSync(extra, 'utf8')) : {};
  const dates = posts.map((p) => p.date).filter(Boolean).sort((a, b) => b - a);
  const iso = (t) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
  return {
    posts: more.posts ?? posts.length,
    lastPost: dates.length ? iso(dates[0]) : null,
    sympathyAvg: posts.length ? Math.round(posts.reduce((n, p) => n + (p.sympathy || 0), 0) / posts.length) : null,
    commentsAvg: posts.length ? Math.round(posts.reduce((n, p) => n + (p.comments || 0), 0) / posts.length) : null,
    neighbors: more.neighbors ?? null,
    visitorsToday: more.visitorsToday ?? null,
    checkedAt: more.checkedAt || (existsSync(list) ? iso(statSync(list).mtimeMs) : null),
  };
}

writeFileSync(outFile, JSON.stringify({ updatedAt, sites, blog: blogStats(), campaigns }, null, 1) + '\n');
console.log(`wrote ${campaigns.length} campaigns → web/data/campaigns.json`);
