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
 * waiting: applied, application closed, announcement not yet
 * open   : applied, still recruiting
 * missed : applied, announcement passed without selection
 * done   : review posted (site says so, or I saved my post link)
 */
export function phaseOf(c, rec = {}, today = todayISO()) {
  if (c.status === 'reviewed' || c.status === 'ended' || (c.status === 'selected' && rec.postUrl)) {
    return { id: 'done', label: '리뷰 완료', target: null };
  }
  if (c.status === 'selected') return { id: 'review', label: '선정', target: c.reviewEnd };
  if (c.applyEnd && today <= c.applyEnd) return { id: 'open', label: '모집중', target: c.announce };
  if (c.announce && today <= c.announce) return { id: 'waiting', label: '발표 대기', target: c.announce };
  return { id: 'missed', label: '발표 지남', target: c.announce };
}

/** My progress on a selected campaign. */
export const STAGES = {
  plan: { label: '방문일 정하기', ic: 'calendar' },
  visit: { label: '방문 예정', ic: 'pin' },
  write: { label: '리뷰 쓸 차례', ic: 'pen' },
  posted: { label: '리뷰 완료', ic: 'check' },
};
export function stageOf(c, rec, today = todayISO()) {
  if (c.status !== 'selected' && c.status !== 'reviewed' && c.status !== 'ended') return null;
  if (rec.postUrl || c.status !== 'selected') return 'posted';
  if (!rec.visit) return 'plan';
  return rec.visit >= today ? 'visit' : 'write';
}

export const PHASE_ORDER = { review: 0, waiting: 1, open: 2, missed: 3, done: 4 };

export function enrich(campaigns, today = todayISO()) {
  return campaigns.map((c) => withRec(c, today));
}

/** Re-derive the fields that depend on my record (call after the record changes). */
export function withRec(c, today = todayISO()) {
  const rec = getRec(c.key);
  const phase = phaseOf(c, rec, today);
  const dday = phase.target ? daysBetween(today, phase.target) : null;
  const stage = stageOf(c, rec, today);
  const x = { ...c, rec, phase, dday, stage, photos: c.photos || [] };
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
  if (c.rec.visit) ev.push({ date: c.rec.visit, kind: 'visit', label: '방문', c });
  if (c.phase.id === 'review') {
    ev.push({ date: c.reviewEnd, kind: 'deadline', label: '리뷰 마감', c });
  } else if (c.phase.id === 'open' || c.phase.id === 'waiting') {
    if (c.announce) ev.push({ date: c.announce, kind: 'announce', label: '발표', c });
  }
  return ev.filter((e) => e.date);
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
    c.rec.visit ? `방문 ${dateForms(c.rec.visit)}` : '',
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
