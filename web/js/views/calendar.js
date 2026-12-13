import { icon } from '../icons.js';
import { esc, todayISO, eventsOf, fmtMDW, fmtTime } from '../model.js';
import { siteBadge, thumb, deadlineBadge } from '../components.js';
import { multiMap } from '../mapbox.js';
import { mountSearch } from '../search.js';

const KIND = { visit: '방문 예정', visited: '다녀옴', posted: '리뷰 완료', deadline: '리뷰 마감', announce: '발표' };
const ORDER = { posted: 0, visited: 1, visit: 2, deadline: 3, announce: 4 };

// Legend doubles as a filter: on busy days 발표 can hide the visits and deadlines that matter.
const LEGEND = [['visit', '방문 예정'], ['visited', '다녀옴'], ['posted', '리뷰 완료'], ['deadline', '리뷰 마감'], ['announce', '발표'], ['window', '리뷰 기간']];
// v2: 다녀옴 and 리뷰 완료 were added; an older saved choice would hide them.
const KINDS_KEY = 'cal-kinds-v2';
function loadKinds() {
  try {
    const v = JSON.parse(localStorage.getItem(KINDS_KEY) || 'null');
    if (Array.isArray(v)) return new Set(v.filter((k) => LEGEND.some(([id]) => id === k)));
  } catch { /* storage blocked */ }
  return new Set(LEGEND.map(([id]) => id));
}
const saveKinds = (set) => { try { localStorage.setItem(KINDS_KEY, JSON.stringify([...set])); } catch { /* storage blocked */ } };

const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function dayDetail(date, events, sites) {
  if (!events.length) return `<p class="muted">${fmtMDW(date)} 일정이 없어요.</p>`;
  return `<h3 class="day-title">${icon('calendar', 18)}${fmtMDW(date)}<span class="count-pill">${events.length}건</span></h3>
  <ul class="day-list">${events
    .map((e) => `<li class="ev-${e.kind}" data-peek="${esc(e.c.key)}">
      ${thumb(e.c, 'sm')}
      <button type="button" class="day-main" data-open="${esc(e.c.key)}"><b>${esc(e.c.name)}</b>
        <small><span class="ev-tag ev-tag-${e.kind}">${KIND[e.kind]}${e.time ? ` ${fmtTime(e.time)}` : ''}</span>${siteBadge(e.c.site, sites)}</small></button>
      <a class="icon-btn" href="${esc(e.c.url)}" target="_blank" rel="noopener" aria-label="${esc(e.c.name)} 캠페인 열기">${icon('external', 16)}</a>
    </li>`)
    .join('')}</ul>`;
}

/** Shops I still have to visit, on one map, in visit order (undecided ones last). */
function togoMap(list) {
  const togo = list.filter((c) => c.stage === 'plan' || c.stage === 'visit')
    .sort((a, b) => (a.rec.visit || '9999').localeCompare(b.rec.visit || '9999') || (a.reviewEnd || '').localeCompare(b.reviewEnd || ''));
  if (!togo.length) return '';
  const items = togo.map((c) => ({ c, tone: c.rec.visit ? 'visit' : 'plan' }));
  const located = items.filter((x) => x.c.lat != null);
  return `<section class="block togo">
    <h2 class="sheet-sub">${icon('map', 18)}가야 할 곳<span class="count-pill">${togo.length}곳</span></h2>
    ${multiMap(located)}
    <ol class="togo-list">${located.map((x, i) => `<li><button type="button" data-open="${esc(x.c.key)}"><b class="mm-no mm-${x.tone}">${i + 1}</b>
      <span class="togo-name">${esc(x.c.name)}<small>${esc(x.c.region || '')} · ${x.c.rec.visit ? `방문 ${fmtMDW(x.c.rec.visit)}${x.c.rec.time ? ` ${fmtTime(x.c.rec.time)}` : ''}` : '방문일 미정'}</small></span>
      ${deadlineBadge(x.c, 'sm')}</button></li>`).join('')}</ol>
    ${items.length > located.length ? `<p class="muted small">위치를 찾지 못한 곳: ${items.filter((x) => x.c.lat == null).map((x) => esc(x.c.name)).join(', ')}</p>` : ''}
  </section>`;
}

export function renderCalendar(root, data) {
  const { list, sites } = data;
  const today = todayISO();
  const now = new Date();
  const state = { y: now.getFullYear(), m: now.getMonth(), sel: today, kinds: loadKinds() };
  const byDate = new Map();
  for (const e of list.flatMap(eventsOf)) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }
  // Review windows of selected campaigns, drawn as a band across the days.
  const windows = list.filter((c) => c.phase.id === 'review' && c.reviewStart && c.reviewEnd);

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Month view</p><h1 class="page-title"><em>Calendar</em><span>달력</span></h1>
    <div class="legend" id="legend" role="group" aria-label="달력에 보일 일정 고르기"></div>
    <p class="muted small legend-hint">눌러서 켜고 끌 수 있어요. 발표가 많은 날은 발표를 꺼 두면 방문일과 마감일이 잘 보여요.</p>
  </header>
  <div class="view-search" id="cal-search"></div>
  <div class="cal-wrap">
    <div class="cal">
      <div class="cal-nav">
        <button class="icon-btn" id="prev" aria-label="이전 달">${icon('chevronLeft', 18)}</button>
        <h2 id="month"></h2>
        <button class="icon-btn" id="next" aria-label="다음 달">${icon('chevronRight', 18)}</button>
        <button class="chip" id="today">오늘</button>
      </div>
      <div class="cal-grid cal-week">${['일', '월', '화', '수', '목', '금', '토'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid" id="days"></div>
    </div>
    <aside class="cal-detail panel" id="detail" aria-live="polite"></aside>
  </div>
  ${togoMap(list)}`;

  const draw = () => {
    const { y, m, kinds } = state;
    root.querySelector('#legend').innerHTML = LEGEND.map(([id, label]) =>
      `<button type="button" class="lg lg-${id}" data-kind="${id}" aria-pressed="${kinds.has(id)}">${label}</button>`).join('');
    root.querySelector('#month').textContent = `${y}년 ${m + 1}월`;
    const first = new Date(y, m, 1).getDay();
    const last = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < first; i++) cells.push('<span class="day blank"></span>');
    for (let d = 1; d <= last; d++) {
      const date = iso(y, m, d);
      const evs = (byDate.get(date) || []).filter((e) => kinds.has(e.kind));
      const inWindow = kinds.has('window') && windows.some((c) => date >= c.reviewStart && date <= c.reviewEnd);
      // Shop names in their event colour; announcements (many, not mine yet) only as a count.
      const named = evs.filter((e) => e.kind !== 'announce').sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
      const ann = evs.length - named.length;
      const names = named.map((e) => `<span class="pill-name pn-${e.kind}">${esc(e.c.name)}</span>`).join('')
        + (ann ? `<span class="pill-name pn-announce">발표 ${ann}</span>` : '');
      cells.push(`<button class="day${date === today ? ' today' : ''}${date === state.sel ? ' sel' : ''}${inWindow ? ' window' : ''}${evs.length ? ' has' : ''}" data-date="${date}" aria-label="${fmtMDW(date)} 일정 ${evs.length}건">
        <span class="num">${d}</span><span class="pills">${names}</span>
      </button>`);
    }
    root.querySelector('#days').innerHTML = cells.join('');
    const all = byDate.get(state.sel) || [];
    const shown = all.filter((e) => kinds.has(e.kind));
    root.querySelector('#detail').innerHTML = dayDetail(state.sel, shown, sites)
      + (all.length > shown.length ? `<p class="muted small">꺼 둔 일정 ${all.length - shown.length}건은 숨겼어요.</p>` : '');
  };

  const shift = (n) => { const d = new Date(state.y, state.m + n, 1); state.y = d.getFullYear(); state.m = d.getMonth(); draw(); };
  root.querySelector('#prev').onclick = () => shift(-1);
  root.querySelector('#next').onclick = () => shift(1);
  root.querySelector('#today').onclick = () => { state.y = now.getFullYear(); state.m = now.getMonth(); state.sel = today; draw(); };
  root.querySelector('#legend').addEventListener('click', (e) => {
    const b = e.target.closest('[data-kind]'); if (!b) return;
    const k = b.dataset.kind;
    if (state.kinds.has(k)) state.kinds.delete(k); else state.kinds.add(k);
    saveKinds(state.kinds);
    draw();
  });
  root.querySelector('#days').addEventListener('click', (e) => {
    const b = e.target.closest('[data-date]'); if (!b) return; state.sel = b.dataset.date; draw();
  });
  mountSearch(root.querySelector('#cal-search'), () => data, { placeholder: '가게나 날짜로 찾기' });
  draw();
}
