import { icon } from '../icons.js';
import { esc, sortByUrgency, matches } from '../model.js';
import { campaignCard, emptyState } from '../components.js';
import { mountSearch } from '../search.js';

const PHASES = [
  ['all', '전체 상태'], ['review', '가야 할 곳'], ['waiting', '발표 대기'],
  ['open', '모집중'], ['missed', '발표 지남'], ['done', '리뷰 완료'],
];

function select(id, label, ic, options, value) {
  return `<label class="select">${icon(ic, 18)}<span class="sr-only">${label}</span>
    <select id="${id}" aria-label="${label}">${options
      .map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`)
      .join('')}</select>${icon('chevronDown', 16, 'select-caret')}</label>`;
}

export function renderList(root, data, params) {
  const { list, sites } = data;
  const state = {
    phase: params.get('phase') || 'all',
    site: params.get('site') || 'all',
    q: params.get('q') || '',
  };

  root.innerHTML = `
  <header class="view-head"><h1>${icon('list', 22)}목록</h1><span class="count-pill" id="count"></span></header>
  <div class="filters">
    <div id="list-search"></div>
    <div class="filter-row">
      ${select('phase', '상태', 'flag', PHASES, state.phase)}
      ${select('site', '사이트', 'external', [['all', '모든 사이트'], ...sites.map((s) => [s.id, s.name])], state.site)}
    </div>
  </div>
  <div class="card-grid" id="cards"></div>`;

  const draw = () => {
    const q = state.q.trim();
    const rows = sortByUrgency(
      list.filter((c) =>
        (state.phase === 'all' || c.phase.id === state.phase) &&
        (state.site === 'all' || c.site === state.site) &&
        (!q || matches(c, q))),
    );
    root.querySelector('#count').textContent = `${rows.length}건`;
    root.querySelector('#cards').innerHTML = rows.length
      ? rows.map((c) => campaignCard(c, sites)).join('')
      : emptyState('조건에 맞는 캠페인이 없어요.');
  };

  // Typing filters the cards below, so no extra dropdown here.
  mountSearch(root.querySelector('#list-search'), () => data, {
    value: state.q,
    dropdown: false,
    placeholder: '목록에서 찾기',
    onInput: (q) => { state.q = q; draw(); },
  });
  root.querySelector('#phase').addEventListener('change', (e) => { state.phase = e.target.value; draw(); });
  root.querySelector('#site').addEventListener('change', (e) => { state.site = e.target.value; draw(); });
  draw();
}
