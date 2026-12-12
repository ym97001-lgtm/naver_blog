// Reads the shop's visit rules (free text from the campaign page) and checks a planned
// visit against them. Rules are written by hand on each site, so this is a helper that
// points at likely problems; the original lines are always shown next to it.
import { daysBetween, todayISO, weekday } from './model.js';

const DAYS = '일월화수목금토';
// Lines that state when the shop is NOT serving; their times are not visit windows.
const NOT_WINDOW = /브레이크|라스트\s*오더|휴무|휴게|점심\s*시간|불가/;

/** Bare "4시" in a visit rule almost always means the afternoon; "7:00" is taken as written. */
function hour(ampm, h, hasMinutes) {
  const n = Number(h);
  if (ampm === '오후' && n < 12) return n + 12;
  if (!ampm && !hasMinutes && n >= 1 && n <= 7) return n + 12;
  return n;
}

const ruleLines = (c) => [...(c.info?.visitRules || []), ...(c.info?.hours || [])];

/** Days to book ahead ("2~3일 전 예약", "당일 예약 불가"). Only lines about booking count. */
export function leadDays(c) {
  let n = 0;
  for (const line of ruleLines(c)) {
    if (!/예약/.test(line)) continue;
    // (?<![월/\d]) keeps dates like "12월 25일 전" or "1/25일" out.
    for (const m of line.matchAll(/(?<![월/\d])(\d{1,2})\s*(?:[~-]\s*(\d{1,2})\s*)?일\s*전/g)) n = Math.max(n, Number(m[2] || m[1]));
    if (/당일\s*예약\S*\s*(?:은|이)?\s*불가/.test(line)) n = Math.max(n, 1);
  }
  return n;
}

export function parse(c) {
  const lines = ruleLines(c);
  const t = lines.join('\n');
  const noWeekend = /주말[^\n.]{0,8}(불가|안\s*됨|제외|어렵)/.test(t) || /평일만/.test(t);
  // "금요일 4시 이후" limits Friday's time only; it does not ban the other days.
  const dayFrom = {};
  for (const m of t.matchAll(/([월화수목금토일])요일\s*(오전|오후)?\s*(\d{1,2})\s*시\s*(?:이후|부터)/g)) {
    dayFrom[m[1]] = hour(m[2], m[3], false);
  }
  // Only an explicit "토요일만" / "금, 토요일에만" restricts the days.
  const only = [];
  for (const m of t.matchAll(/((?:[월화수목금토일]\s*[,·/]?\s*)+)요일\s*(?:에)?만/g)) only.push(...m[1].replace(/[^월화수목금토일]/g, ''));
  const windows = [];
  const re = /(평일|주말)?\s*(오전|오후)?\s*(\d{1,2})(?::(\d{2}))?\s*시?\s*[~-]\s*(오전|오후)?\s*(\d{1,2})(?::(\d{2}))?\s*시?/g;
  for (const line of lines) {
    if (NOT_WINDOW.test(line)) continue;
    for (const m of line.matchAll(re)) {
      // Needs a clock sign (시 or :mm) so "2~3일" is not read as a time.
      if (!/시|:\d{2}/.test(m[0])) continue;
      const from = hour(m[2], m[3], m[4] != null) * 60 + Number(m[4] || 0);
      let to = hour(m[5] || m[2], m[6], m[7] != null) * 60 + Number(m[7] || 0);
      if (to <= from) to += 24 * 60; // past midnight
      windows.push({ scope: m[1] || null, from, to });
    }
  }
  return { noWeekend, dayFrom, only: [...new Set(only)], windows };
}

const hm = (min) => `${Math.floor(min / 60) % 24}:${String(min % 60).padStart(2, '0')}`;

/** Problems with the planned visit, as short sentences. Empty when nothing looks wrong. */
export function visitWarnings(c, today = todayISO()) {
  const { visit, time, reserved } = c.rec;
  if (!visit) return [];
  const out = [];
  if ((c.reviewStart && visit < c.reviewStart) || (c.reviewEnd && visit > c.reviewEnd)) out.push('리뷰 기간 밖의 날짜예요.');
  const day = weekday(visit);
  const weekend = day === '토' || day === '일';
  const r = parse(c);
  if (r.noWeekend && weekend) out.push('주말에는 방문할 수 없다고 적혀 있어요.');
  if (r.only.length && !r.only.includes(day)) {
    out.push(`${r.only.sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b)).join(', ')}요일에만 방문할 수 있어요.`);
  }
  if (time) {
    const [h, m] = time.split(':').map(Number);
    const at = h * 60 + m;
    if (r.dayFrom[day] && at < r.dayFrom[day] * 60) out.push(`${day}요일은 ${r.dayFrom[day]}시 이후에 방문할 수 있어요.`);
    const win = r.windows.filter((w) => !w.scope || (w.scope === '주말') === weekend);
    const inside = (w) => (at >= w.from && at <= w.to) || (at + 1440 >= w.from && at + 1440 <= w.to);
    if (win.length && !win.some(inside)) {
      out.push(`방문 가능 시간은 ${win.map((w) => `${hm(w.from)}~${hm(w.to)}`).join(', ')}이에요.`);
    }
  }
  const lead = leadDays(c);
  const left = daysBetween(today, visit);
  if (!reserved && lead && left >= 0 && left < lead) out.push(`방문 ${lead}일 전까지 예약해야 해요. 지금 ${left}일 남았어요.`);
  return out;
}
