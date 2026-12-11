// Date helpers and the "phase" of each campaign relative to today.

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
export function fmtMDW(iso) {
  if (!iso) return '-';
  return `${fmtMD(iso)}(${WEEK[new Date(iso + 'T00:00:00').getDay()]})`;
}

export function dLabel(n) {
  if (n === 0) return 'D-DAY';
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

/**
 * Phase drives colour, label and sort order.
 * review   : selected, review window open → go & write
 * waiting  : applied, application closed, announcement not yet
 * open     : applied, still recruiting
 * missed   : applied, announcement passed without selection
 * done     : review submitted / campaign ended
 */
export function phaseOf(c, today = todayISO()) {
  if (c.status === 'reviewed' || c.status === 'ended') {
    return { id: 'done', label: '리뷰 완료', target: c.resultDate, targetLabel: '결과' };
  }
  if (c.status === 'selected') {
    return { id: 'review', label: '리뷰 작성', target: c.reviewEnd, targetLabel: '리뷰 마감' };
  }
  if (c.applyEnd && today <= c.applyEnd) {
    return { id: 'open', label: '모집중', target: c.announce, targetLabel: '발표' };
  }
  if (c.announce && today <= c.announce) {
    return { id: 'waiting', label: '발표 대기', target: c.announce, targetLabel: '발표' };
  }
  return { id: 'missed', label: '발표 지남', target: c.announce, targetLabel: '발표' };
}

export const PHASE_ORDER = { review: 0, waiting: 1, open: 2, missed: 3, done: 4 };

export function enrich(campaigns, today = todayISO()) {
  return campaigns.map((c) => {
    const phase = phaseOf(c, today);
    const dday = phase.target ? daysBetween(today, phase.target) : null;
    return { ...c, phase, dday };
  });
}

export function sortByUrgency(list) {
  return [...list].sort(
    (a, b) =>
      PHASE_ORDER[a.phase.id] - PHASE_ORDER[b.phase.id] ||
      (a.dday ?? 999) - (b.dday ?? 999) ||
      a.name.localeCompare(b.name, 'ko'),
  );
}

/** Calendar events for one campaign: announcement, review deadline, application close. */
export function eventsOf(c) {
  const ev = [];
  if (c.phase.id === 'review') {
    ev.push({ date: c.reviewEnd, kind: 'deadline', label: '리뷰 마감', c });
    if (c.reviewStart) ev.push({ date: c.reviewStart, kind: 'start', label: '체험 시작', c });
  } else if (c.phase.id === 'open' || c.phase.id === 'waiting') {
    if (c.announce) ev.push({ date: c.announce, kind: 'announce', label: '발표', c });
  }
  return ev.filter((e) => e.date);
}

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
