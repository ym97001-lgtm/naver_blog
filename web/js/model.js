// Date helpers, the "phase" of each campaign, my own stage, and search text.
import { getRec } from './store.js';

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function daysBetween(fromISO, toISO) {
  return Math.round((Date.parse(toISO) - Date.parse(fromISO)) / 86400000);
}

export function fmtMD(iso) {
  if (!iso) return '-';
  const [, m, d] = iso.split('-');
  return `${Number(m)}.${Number(d)}`;
}

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export const weekday = (iso) => WEEK[new Date(iso + 'T00:00:00').getDay()];
export function fmtMDW(iso) {
  if (!iso) return '-';
  return `${fmtMD(iso)}(${weekday(iso)})`;
}
/** "18:30" → "오후 6:30". */
export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const ap = h < 12 ? '오전' : '오후';
  const hh = h % 12 || 12;
  return `${ap} ${hh}${m ? `:${String(m).padStart(2, '0')}` : '시'}`;
}

export function fmtKo(iso) {
  if (!iso) return '-';
  const [, m, d] = iso.split('-');
  return `${Number(m)}월 ${Number(d)}일 ${weekday(iso)}요일`;
}

export function dLabel(n) {
  if (n === 0) return 'D-DAY';
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

/**
 * Phase drives colour, label and sort order.
 * review : selected, review not posted yet
 * waiting: I applied and the announcement has not come yet. `closed` tells whether
 *          the site's recruiting window has ended (the owner counts both as waiting).
 * missed : applied, announcement passed without selection
 * done   : review posted (site says so, or I saved my post link)
 */
export function phaseOf(c, rec = {}, today = todayISO()) {
  if (c.status === 'reviewed' || c.status === 'ended' || (c.status === 'selected' && rec.postUrl)) {
    return { id: 'done', label: '리뷰 완료', target: null };
  }
  if (c.status === 'selected') return { id: 'review', label: '선정', target: c.reviewEnd };
  const until = c.announce || c.applyEnd;
  if (until && today <= until) {
    const closed = Boolean(c.applyEnd) && today > c.applyEnd;
    return { id: 'waiting', label: '발표 대기', target: c.announce, closed };
  }
  return { id: 'missed', label: '발표 지남', target: c.announce };
}

/** My progress on a selected campaign. */
export const STAGES = {
  plan: { label: '방문일 정하기', ic: 'calendar' },
  visit: { label: '방문 예정', ic: 'pin' },
  write: { label: '리뷰 쓸 차례', ic: 'pen' },
  posted: { label: '리뷰 완료', ic: 'check' },
};
/** Visiting is confirmed by me ("다녀왔어요"), not guessed from the date. */
export function stageOf(c, rec) {
  if (c.status !== 'selected' && c.status !== 'reviewed' && c.status !== 'ended') return null;
  if (rec.postUrl || c.status !== 'selected') return 'posted';
  if (rec.visited) return 'write';
  return rec.visit ? 'visit' : 'plan';
}

/** The visit day has passed but I have not said I went. */
export const visitOverdue = (c, today = todayISO()) => c.stage === 'visit' && c.rec.visit < today;

export const PHASE_ORDER = { review: 0, waiting: 1, missed: 3, done: 4 };

export function enrich(campaigns, today = todayISO()) {
  return campaigns.map((c) => withRec(c, today));
}

/** Re-derive the fields that depend on my record (call after the record changes). */
export function withRec(c, today = todayISO()) {
  const rec = getRec(c.key);
  const phase = phaseOf(c, rec, today);
  const dday = phase.target ? daysBetween(today, phase.target) : null;
  const stage = stageOf(c, rec);
  const name = rec.nameFix || tidy(c.name);
  const offer = rec.offerFix || tidy(c.offer);
  const x = { ...c, name, offer, origName: c.name, origOffer: c.offer, rec, phase, dday, stage, photos: c.photos || [] };
  x.search = searchText(x);
  return x;
}

export function sortByUrgency(list) {
  return [...list].sort(
    (a, b) =>
      PHASE_ORDER[a.phase.id] - PHASE_ORDER[b.phase.id] ||
      (a.dday ?? 999) - (b.dday ?? 999) ||
      a.name.localeCompare(b.name, 'ko'),
  );
}

/** Calendar events: my visit, review deadline, announcement. */
export function eventsOf(c) {
  const ev = [];
  // Once I said I went, the visit shows as visited; the review shows on the day I posted it.
  if (c.rec.visit) ev.push({ date: c.rec.visit, kind: c.rec.visited ? 'visited' : 'visit', label: c.rec.visited ? '다녀옴' : '방문', time: c.rec.visited ? '' : c.rec.time, c });
  if (c.rec.postedOn) ev.push({ date: c.rec.postedOn, kind: 'posted', label: '리뷰 완료', c });
  if (c.phase.id === 'review' && c.stage !== 'posted') {
    ev.push({ date: c.reviewEnd, kind: 'deadline', label: '리뷰 마감', c });
  } else if (c.phase.id === 'waiting') {
    if (c.announce) ev.push({ date: c.announce, kind: 'announce', label: '발표', c });
  }
  return ev.filter((e) => e.date);
}

/** Crawled text as written on the site, minus stray bullets, doubled spaces and spaces before punctuation. */
export function tidy(t) {
  return String(t || '')
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/^[\s★☆※*•·\-]+/, '')
    .replace(/\s+([,.)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const SEASON = { 봄: [3, 4, 5], 여름: [6, 7, 8], 가을: [9, 10, 11], 겨울: [12, 1, 2] };
/** Notes about the crawled offer that may be wrong: a season that is not the visit month's. */
export function textHints(c, today = todayISO()) {
  if (c.rec.offerFix) return [];
  const month = Number((c.rec.visit || today).slice(5, 7));
  const out = [];
  for (const [word, months] of Object.entries(SEASON)) {
    if (new RegExp(`${word}\\s*(메뉴|한정|시즌|신메뉴)`).test(c.offer) && !months.includes(month)) out.push(`'${word}' 메뉴라고 적혀 있어요. 지금 가능한 메뉴인지 확인해 보세요`);
  }
  if (/(?<![\d\s])\s?인\s*기준|^인\s*기준/.test(c.offer) && !/\d\s*인\s*기준/.test(c.offer)) out.push("'인 기준' 앞에 인원 숫자가 빠진 것 같아요. 사이트 원문을 확인해 보세요");
  return out;
}

/** Split "A + B / C" offers into short lines so they read as a list. */
export function offerLines(offer) {
  // Split on "+", " / " and ": " but never inside brackets, so "(A + B)" stays one line.
  const text = String(offer || '');
  const out = [];
  let depth = 0, cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    const sep = depth === 0 && (ch === '+' || (ch === '/' && text[i - 1] === ' ' && text[i + 1] === ' ') || (ch === ':' && text[i + 1] === ' '));
    if (sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

// Every date is indexed in the ways people type it: 12.19 / 12/19 / 12월 19일 / 2026-12-19.
function dateForms(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${iso} ${m}.${d} ${m}/${d} ${m}월${d}일 ${m}월 ${d}일 ${y}.${m}.${d}`;
}

const SITE_NAME = { gangnam: '강남맛집', reviewplace: '리뷰플레이스', reviewnote: '리뷰노트' };
function searchText(c) {
  return [
    c.name, c.region, c.offer, c.address, SITE_NAME[c.site], c.phase.label,
    c.stage ? STAGES[c.stage].label : '', c.rec.postUrl ? '리뷰 완료 포스팅 작성 완료' : '',
    c.rec.visit ? `방문 ${dateForms(c.rec.visit)}` : '', c.rec.visited ? '방문 완료 다녀옴' : '',
    c.rec.note || '', (c.info?.keywords || []).join(' '),
    dateForms(c.announce), dateForms(c.reviewEnd), dateForms(c.reviewStart), dateForms(c.applyEnd),
  ].join(' ').toLowerCase();
}

/** All words must appear somewhere (spaces between words are optional). */
export function matches(c, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = c.search;
  const tight = hay.replace(/\s+/g, '');
  return words.every((w) => hay.includes(w) || tight.includes(w));
}

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// ---------- savings ----------
/** Won amount written in the offer ("3만원 체험권", "39,000원 상당"), or 0 when none. */
const AMOUNTS = [
  // 3만원, 3.5만원, 3만5천원, 1만 5천원
  [/(?<![\d.,])(\d+(?:\.\d+)?)\s*만(?:\s*(\d)\s*천)?\s*원/g, (m) => Number(m[1]) * 10000 + Number(m[2] || 0) * 1000],
  // 39,000원, 39000원
  [/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{4,7})\s*원/g, (m) => Number(m[1].replace(/,/g, ''))],
  // 5천원
  [/(?<![\d.,])(\d)\s*천\s*원/g, (m) => Number(m[1]) * 1000],
];
export function offerValue(offer) {
  // The first amount written wins: "39,000원 상당 (2인 7만원)" is 39,000.
  let best = null;
  for (const [re, val] of AMOUNTS) {
    for (const m of String(offer).matchAll(re)) if (!best || m.index < best.at) best = { at: m.index, v: val(m) };
  }
  return best ? best.v : 0;
}

/** What one selected campaign is worth: my own figure first, then the offer text. */
export const savedValue = (c) => c.rec.value || offerValue(c.offer);
/** I went (or posted): the saving is real, not expected. */
export const wentThere = (c) => c.stage === 'write' || c.stage === 'posted';
/** Net saving: the offer's worth minus what I paid on top. Never below 0. */
export const netSaved = (c) => Math.max(0, savedValue(c) - (c.rec.extra || 0));

/** Spending groups for the savings view. */
export const KINDS = [
  ['food', '음식'], ['culture', '문화생활'], ['beauty', '뷰티'], ['etc', '기타'],
];
const KIND_OF = { meal: 'food', meat: 'food', cafe: 'food', bar: 'food', seafood: 'food', noodle: 'food', beauty: 'beauty', activity: 'culture' };
export const kindOf = (c) => KIND_OF[c.category] || 'etc';

/** The day a saving counts on: my visit, else the review start, else the announcement. */
export const savedOn = (c) => c.rec.visit || c.reviewStart || c.announce || '';

/** District (구/군/시) from the address, for grouping by area; falls back to the site's region. */
export function districtOf(c) {
  const m = (c.address || '').match(/(?:^|\s)([가-힣]{1,6}(?:구|군))(?=\s|$)/) || (c.address || '').match(/(?:^|\s)([가-힣]{2,5}시)(?=\s|$)/);
  if (m && !/^(서울|부산|대구|인천|광주|대전|울산|세종)/.test(m[1])) return m[1];
  return c.region || '지역 미상';
}

/** Straight-line distance in km between two campaigns with coordinates. */
export function kmBetween(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
