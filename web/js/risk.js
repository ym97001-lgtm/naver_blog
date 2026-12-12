// Conditions that can cost a penalty when missed: writing the review at the shop, sending the
// link to the shop, booking ahead, or visiting only on some days and hours. Read from the shop's
// rules on the campaign page; shown as badges above the card so they stand out from the D-day.
import { leadDays, parse } from './visit-rules.js';

const lines = (c) => [...(c.info?.visitRules || []), ...(c.info?.hours || []), c.info?.missionText || ''].filter(Boolean);
const find = (c, re) => lines(c).find((l) => re.test(l)) || '';

/** @returns {{ id: string, label: string, why: string }[]} most serious first. */
export function riskFlags(c) {
  if (!c.info) return [];
  const out = [];
  const onSite = find(c, /현장\s*(에서)?\s*(리뷰|작성|포스팅|업로드)|방문\s*당일\s*(리뷰|작성|포스팅|업로드)|매장\s*(에서|내)\s*(리뷰|작성)/);
  if (onSite) out.push({ id: 'onsite', label: '현장 작성 필수', why: onSite });
  const send = find(c, /(링크|url|URL|주소)[^.]{0,12}(전송|보내|제출|공유|전달)|(사장님|매장|업체)[^.]{0,8}확인\s*(받|후)|카톡\s*채널|카카오\s*채널/);
  if (send) out.push({ id: 'send', label: '링크 전송·확인 필수', why: send });
  const lead = leadDays(c);
  const book = find(c, /예약\s*(필수|필요|후\s*방문|하고\s*방문|하셔야|해야)|사전\s*예약|미리\s*예약|예약\s*없이\s*(방문\s*)?불가/);
  if (lead || book) out.push({ id: 'book', label: lead ? `예약 필수 (${lead}일 전)` : '예약 필수', why: book || `방문 ${lead}일 전까지 예약` });
  const r = parse(c);
  if (r.only.length || r.noWeekend) {
    // "토요일만 주말 방문 가능" next to a weekday rule means "of the weekend, Saturday only":
    // name the days only when the rule says nothing else about weekdays or weekends.
    const onlyLine = find(c, /요일\s*(에)?만/);
    const mixed = /주말|평일/.test(onlyLine) || r.windows.some((w) => w.scope);
    const label = r.only.length ? (mixed ? '방문 요일 제한' : `${r.only.join(', ')}요일만`) : '평일만';
    out.push({ id: 'days', label, why: onlyLine || find(c, /요일|주말|평일/) });
  }
  if (r.windows.length || Object.keys(r.dayFrom).length) {
    out.push({ id: 'hours', label: '방문 시간 제한', why: find(c, /\d\s*시|\d{1,2}:\d{2}/) });
  }
  return out;
}
