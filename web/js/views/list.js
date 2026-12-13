import { icon } from '../icons.js';
import { esc, sortByUrgency, matches, districtOf, savedValue, todayISO } from '../model.js';
import { campaignCard, emptyState, secHead } from '../components.js';
import { campaignTable } from '../table.js';
import { mountSearch } from '../search.js';

// Where each campaign stands for me. Places I won come first: they have deadlines; the long
// list of applications waits below.
const TYPES = [
  { id: 'selected', ko: '선정된 곳', en: 'Selected', ic: 'gift', fits: (c) => c.stage === 'plan' || c.stage === 'visit' },
  { id: 'visited', ko: '다녀온 곳', en: 'Visited', ic: 'pen', fits: (c) => c.stage === 'write' },
  { id: 'applied', ko: '신청한 곳', en: 'Applied', ic: 'send', fits: (c) => c.phase.id === 'waiting' },
  { id: 'done', ko: '리뷰 완료', en: 'Done', ic: 'check', fits: (c) => c.phase.id === 'done' },
  { id: 'missed', ko: '발표 지남', en: 'Missed', ic: 'clock', fits: (c) => c.phase.id === 'missed' },
];
const typeOf = (c) => TYPES.find((t) => t.fits(c))?.id || 'missed';
// Old links (#list?phase=waiting) still land on the right tab.
const ALIAS = { waiting: 'applied', open: 'applied', closed: 'applied', review: 'selected' };
const byDate = (f) => (a, b) => (f(a) || '9999').localeCompare(f(b) || '9999');
const SORTS = [
  ['urgent', '급한 순', sortByUrgency],
  ['announce', '발표일 빠른 순', (l) => [...l].sort(byDate((c) => c.announce))],
  ['apply', '신청 마감 빠른 순', (l) => [...l].sort(byDate((c) => c.applyEnd))],
  ['value', '체험권 금액 큰 순', (l) => [...l].sort((a, b) => savedValue(b) - savedValue(a))],
];
const FIRST = 12, MORE = 24;

function select(id, label, ic, options, value) {
  return `<label class="select">${icon(ic, 18)}<span class="sr-only">${label}</span>
    <select id="${id}" aria-label="${label}">${options
      .map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`)
      .join('')}</select>${icon('chevronDown', 16, 'select-caret')}</label>`;
}

export function renderList(root, data, params) {
  const { list, sites } = data;
  const today = todayISO();
  const asked = params.get('type') || params.get('phase') || 'all';
  const state = {
    type: ALIAS[asked] || (TYPES.some((t) => t.id === asked) ? asked : 'all'),
    rec: params.get('phase') === 'closed' ? 'closed' : ['open', 'closed'].includes(params.get('rec')) ? params.get('rec') : 'all',
    site: params.get('site') || 'all',
    gu: params.get('gu') || 'all',
    sort: SORTS.some(([v]) => v === params.get('sort')) ? params.get('sort') : 'urgent',
    todayOnly: params.get('today') === '1',
    // Cards or the management table (default); the table has its own column sort.
    view: localStorage.getItem('list-view') === 'cards' ? 'cards' : 'rows',
    tsort: { col: '', dir: 'asc' },
    q: params.get('q') || '',
    limit: {},
  };
  const gus = [...list.reduce((m, c) => m.set(districtOf(c), (m.get(districtOf(c)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const annToday = list.filter((c) => c.announce === today).length;

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Every campaign</p><h1 class="page-title"><em>Index</em><span>목록</span><span class="count-pill" id="count"></span></h1></header>
  <div class="filters">
    <div class="seg" id="seg" role="tablist" aria-label="유형"></div>
    <div id="list-search"></div>
    <div class="filter-row">
      ${select('site', '사이트', 'external', [['all', '모든 사이트'], ...sites.map((s) => [s.id, s.name])], state.site)}
      ${select('gu', '지역(구)', 'pin', [['all', '모든 지역'], ...gus.map(([g, n]) => [g, `${g} (${n})`])], state.gu)}
      <span id="sort-wrap">${select('sort', '정렬', 'list', SORTS.map(([v, l]) => [v, l]), state.sort)}</span>
      <span id="rec-wrap">${select('rec', '모집 상태', 'flag', [['all', '모집 전체'], ['open', '모집 진행중만'], ['closed', '모집 마감만']], state.rec)}</span>
      <label class="toggle-pill seg-sub${state.todayOnly ? ' on' : ''}" id="today-wrap"><input type="checkbox" id="today-only"${state.todayOnly ? ' checked' : ''}>${icon('bell', 15)}오늘 발표만<b class="tp-n">${annToday}</b></label>
      <div class="view-switch" role="group" aria-label="보기 방식">
        <button type="button" data-view="cards" aria-pressed="${state.view === 'cards'}">${icon('grid', 15)}카드</button>
        <button type="button" data-view="rows" aria-pressed="${state.view === 'rows'}">${icon('list', 15)}리스트</button>
      </div>
      <button type="button" class="chip" id="prio" hidden>${icon('flag', 14)}우선순위 순으로</button>
    </div>
  </div>
  <div id="cards"></div>`;

  const sortRows = (rows) => SORTS.find(([v]) => v === state.sort)[2](rows);
  const grid = (rows) => `<div class="ccard-grid">${rows.map((c) => campaignCard(c, sites)).join('')}</div>`;
  /** One type's cards, cut to a page with a button for the next page. */
  const pageOf = (t, rows, first) => {
    const n = state.limit[t.id] || first;
    const left = rows.length - n;
    return grid(sortRows(rows).slice(0, n))
      + (left > 0 ? `<button type="button" class="link-btn more-btn" data-more="${t.id}" data-first="${first}">${icon('chevronDown', 15)}${t.ko} ${Math.min(left, MORE)}곳 더 보기<small>남은 ${left}곳</small></button>` : '');
  };

  const draw = () => {
    const q = state.q.trim();
    const pool = list.filter((c) => (state.site === 'all' || c.site === state.site)
      && (state.gu === 'all' || districtOf(c) === state.gu)
      && (!state.todayOnly || c.announce === today)
      && (!q || matches(c, q)));
    const byType = Object.fromEntries(TYPES.map((t) => [t.id, []]));
    for (const c of pool) byType[typeOf(c)].push(c);
    byType.applied = byType.applied.filter((c) => state.rec === 'all' || (state.rec === 'closed' ? c.phase.closed : !c.phase.closed));

    root.querySelector('#seg').innerHTML = [{ id: 'all', ko: '전체', ic: 'list' }, ...TYPES]
      .map((t) => {
        const n = t.id === 'all' ? TYPES.reduce((s, x) => s + byType[x.id].length, 0) : byType[t.id].length;
        return `<button type="button" role="tab" class="seg-btn" data-type="${t.id}" aria-selected="${state.type === t.id}">${icon(t.ic, 15)}<span>${t.ko}</span><b>${n}</b></button>`;
      })
      .join('');
    root.querySelector('#rec-wrap').hidden = !(state.type === 'applied' || state.type === 'all');
    root.querySelector('#today-wrap').classList.toggle('on', state.todayOnly);

    const shown = state.type === 'all' ? TYPES : TYPES.filter((t) => t.id === state.type);
    const total = shown.reduce((s, t) => s + byType[t.id].length, 0);
    root.querySelector('#count').textContent = `${total}건`;
    if (!total) { root.querySelector('#cards').innerHTML = emptyState(state.todayOnly ? '오늘 발표하는 캠페인이 없어요.' : '조건에 맞는 캠페인이 없어요.'); return; }
    // "전체" shows every type as its own section so the kinds never mix.
    root.querySelector('#sort-wrap').hidden = state.view === 'rows';
    // The table is one list for everything: priority order already puts open work first.
    if (state.view === 'rows') {
      root.querySelector('#cards').innerHTML = campaignTable(shown.flatMap((t) => byType[t.id]), sites, state.tsort);
      return;
    }
    root.querySelector('#cards').innerHTML = state.type === 'all'
      ? shown.filter((t) => byType[t.id].length).map((t, i) => `<section class="block type-group" id="lt-${t.id}">
          ${secHead(i + 1, t.en, t.ko, `<span class="count-pill">${byType[t.id].length}곳</span>`)}${pageOf(t, byType[t.id], t.id === 'applied' ? FIRST : MORE)}</section>`).join('')
      : pageOf(shown[0], byType[state.type], MORE);
    root.querySelectorAll('#cards .reveal').forEach((el) => el.classList.add('in'));
  };

  const keepHash = () => {
    const p = new URLSearchParams();
    if (state.type !== 'all') p.set('type', state.type);
    if (state.site !== 'all') p.set('site', state.site);
    if (state.gu !== 'all') p.set('gu', state.gu);
    if (state.sort !== 'urgent') p.set('sort', state.sort);
    if (state.rec !== 'all') p.set('rec', state.rec);
    if (state.todayOnly) p.set('today', '1');
    history.replaceState(null, '', `#list${p.toString() ? `?${p}` : ''}`);
  };
  const reset = () => { state.limit = {}; keepHash(); draw(); };

  // Typing filters the cards below, so no extra dropdown here.
  mountSearch(root.querySelector('#list-search'), () => data, {
    value: state.q,
    dropdown: false,
    placeholder: '목록에서 찾기',
    onInput: (q) => { state.q = q; state.limit = {}; draw(); },
  });
  root.querySelector('#seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    state.type = b.dataset.type;
    reset();
  });
  root.querySelector('#cards').addEventListener('click', (e) => {
    const b = e.target.closest('[data-more]');
    if (!b) return;
    const id = b.dataset.more;
    state.limit[id] = (state.limit[id] || Number(b.dataset.first)) + MORE;
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
  });
  for (const id of ['site', 'gu', 'sort', 'rec']) root.querySelector(`#${id}`).addEventListener('change', (e) => { state[id] = e.target.value; reset(); });
  root.querySelector('#today-only').addEventListener('change', (e) => { state.todayOnly = e.target.checked; reset(); });
  root.querySelector('.view-switch').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    state.view = b.dataset.view;
    localStorage.setItem('list-view', state.view);
    root.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  });
  // Table sort: click a column title (again to flip); "우선순위 순으로" goes back to deadline order.
  root.querySelector('#cards').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b) return;
    e.stopPropagation();
    const col = b.dataset.sort;
    state.tsort = state.tsort.col === col ? { col, dir: state.tsort.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: 'asc' };
    root.querySelector('#prio').hidden = false;
    draw();
  });
  root.querySelector('#cards').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('tr[data-open]')) e.target.click();
  });
  root.querySelector('#prio').addEventListener('click', () => { state.tsort = { col: '', dir: 'asc' }; root.querySelector('#prio').hidden = true; draw(); });
  draw();
}
