// "오늘 할 일": the next concrete step for every campaign that needs one, most urgent first.
// Each task names one action so the home screen works as a to-do list.
import { daysBetween, todayISO, fmtMDW, fmtTime, dLabel, visitOverdue } from './model.js';
import { leadDays } from './visit-rules.js';

/**
 * @returns {{ c, kind, title, sub, due, rank }[]}
 * kind: book | today | overdue | write | submit | announce
 */
export function todayTasks(list, today = todayISO()) {
  const out = [];
  const add = (t) => out.push(t);
  for (const c of list) {
    if (c.status !== 'selected') continue;
    const left = c.reviewEnd ? daysBetween(today, c.reviewEnd) : 99;
    const { visit, time, reserved, postUrl, submitted } = c.rec;
    if (c.stage === 'plan') {
      const lead = leadDays(c);
      add({ c, kind: 'book', title: '예약하고 방문일 정하기', sub: lead ? `방문 ${lead}일 전까지 예약 필요` : `리뷰 마감 ${dLabel(left)}`, due: left, rank: 2 });
    } else if (c.stage === 'visit' && visitOverdue(c, today)) {
      add({ c, kind: 'overdue', title: '다녀오셨나요?', sub: `${fmtMDW(visit)} 방문 예정이었어요`, due: -1, rank: 0 });
    } else if (c.stage === 'visit') {
      const d = daysBetween(today, visit);
      if (d === 0) add({ c, kind: 'today', title: `오늘 방문${time ? ` ${fmtTime(time)}` : ''}`, sub: c.address || '', due: 0, rank: 0 });
      else if (d === 1) add({ c, kind: 'today', title: `내일 방문${time ? ` ${fmtTime(time)}` : ''}`, sub: c.address || '', due: 1, rank: 1 });
      if (!reserved) add({ c, kind: 'book', title: '가게에 예약 연락하기', sub: `${fmtMDW(visit)} 방문`, due: d, rank: 1 });
    } else if (c.stage === 'write') {
      add({ c, kind: 'write', title: '리뷰 쓰기', sub: `마감 ${fmtMDW(c.reviewEnd)} (${dLabel(left)})`, due: left, rank: left <= 3 ? 0 : 2 });
    }
    if (postUrl && !submitted) add({ c, kind: 'submit', title: '사이트에 리뷰 등록하기', sub: '포스팅 링크를 캠페인 사이트에 제출', due: left, rank: 1 });
  }
  const announcing = list.filter((c) => c.phase.id === 'waiting' && c.announce === today);
  if (announcing.length) {
    add({ c: announcing[0], kind: 'announce', title: `오늘 발표 ${announcing.length}곳`, sub: '선정되면 바로 예약부터', due: 0, rank: 3, count: announcing.length });
  }
  return out.sort((a, b) => a.rank - b.rank || a.due - b.due);
}
