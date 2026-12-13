// Management table for the list: one row per campaign, sortable by any column.
// Default order is "priority": the nearest deadline first, finished reviews sink to the bottom.
import { icon } from './icons.js';
import { esc, fmtMD, STAGES } from './model.js';
import { siteBadge } from './components.js';
import { deadlineOf, dText } from './shop.js';

export function statusOf(c) {
  if (c.stage) return { text: STAGES[c.stage].label, tone: c.stage };
  if (c.phase.id === 'waiting') return c.phase.closed ? { text: '발표 대기', tone: 'wait' } : { text: '모집 중', tone: 'open' };
  if (c.phase.id === 'missed') return { text: '발표 지남', tone: 'off' };
  return { text: '종료', tone: 'off' };
}

const finished = (c) => c.stage === 'posted' || c.phase.id === 'done' || c.phase.id === 'missed';
const dueDate = (c) => deadlineOf(c)?.date || '';

export const COLUMNS = [
  { id: 'region', label: '위치', get: (c) => c.region || '' },
  { id: 'name', label: '상호명', get: (c) => c.name },
  { id: 'apply', label: '신청 기간', get: (c) => c.applyEnd || '' },
  { id: 'due', label: '마감일', get: dueDate },
  { id: 'posted', label: '등록일', get: (c) => c.rec.postedOn || '' },
  { id: 'status', label: '상태', get: (c) => statusOf(c).text },
];

/** Priority: open work by nearest deadline; then finished ones, latest first. */
export function byPriority(a, b) {
  const fa = finished(a), fb = finished(b);
  if (fa !== fb) return fa ? 1 : -1;
  if (fa) return (b.rec.postedOn || b.reviewEnd || '').localeCompare(a.rec.postedOn || a.reviewEnd || '');
  return (dueDate(a) || '9999').localeCompare(dueDate(b) || '9999') || a.name.localeCompare(b.name, 'ko');
}

export function sortRows(rows, sort) {
  if (!sort.col) return [...rows].sort(byPriority);
  const col = COLUMNS.find((x) => x.id === sort.col);
  const dir = sort.dir === 'desc' ? -1 : 1;
  // Empty values always last, whichever way.
  return [...rows].sort((a, b) => {
    const va = col.get(a), vb = col.get(b);
    if (!va !== !vb) return va ? -1 : 1;
    return dir * String(va).localeCompare(String(vb), 'ko') || byPriority(a, b);
  });
}

export function campaignTable(rows, sites, sort) {
  const head = COLUMNS.map((col) => {
    const on = sort.col === col.id;
    const aria = on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none';
    return `<th scope="col" aria-sort="${aria}" class="col-${col.id}"><button type="button" data-sort="${col.id}">${col.label}${icon(on ? (sort.dir === 'desc' ? 'down' : 'up') : 'chevronDown', 13, on ? 'sort-on' : 'sort-off')}</button></th>`;
  }).join('');
  const body = sortRows(rows, sort).map((c) => {
    const d = deadlineOf(c);
    const st = statusOf(c);
    return `<tr class="${finished(c) ? 'is-done' : ''}" data-open="${esc(c.key)}" tabindex="0">
      <td class="col-region">${esc(c.region || '')}</td>
      <th scope="row" class="col-name"><span class="t-name">${esc(c.name)}</span>${siteBadge(c.site, sites)}</th>
      <td class="col-apply">${c.applyStart ? `${fmtMD(c.applyStart)}~${fmtMD(c.applyEnd)}` : fmtMD(c.applyEnd)}</td>
      <td class="col-due">${d ? `<span class="t-due due-${d.level}"><b>${dText(d.d)}</b>${fmtMD(d.date)}<small>${d.label}</small></span>` : '<span class="muted">-</span>'}</td>
      <td class="col-posted">${c.rec.postedOn ? fmtMD(c.rec.postedOn) : '<span class="muted">-</span>'}</td>
      <td class="col-status"><span class="t-st st-${st.tone}">${st.text}</span></td>
    </tr>`;
  }).join('');
  return `<div class="t-wrap"><table class="ctable"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
