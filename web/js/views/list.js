import { icon } from '../icons.js';
import { esc, sortByUrgency } from '../model.js';
import { campaignCard, emptyState } from '../components.js';

const PHASES = [
  ['all', '전체'], ['review', '가야 할 곳'], ['waiting', '발표 대기'],
  ['open', '모집중'], ['missed', '발표 지남'], ['done', '리뷰 완료'],
];

export function renderList(root, { list, sites }, params) {
  const state = {
    phase: params.get('phase') || 'all',
    site: params.get('site') || 'all',
    q: '',
  };

  root.innerHTML = `
  <header class="view-head"><h1>${icon('list', 22)} 목록</h1><span class="muted small" id="count"></span></header>
  <div class="filters">
    <label class="search">${icon('search', 18)}<input id="q" type="search" placeholder="가게·지역 검색" aria-label="가게 또는 지역 검색"></label>
    <div class="chips" role="tablist" id="phase-chips">${PHASES.map(([id, l]) => `<button class="chip" data-phase="${id}">${l}</button>`).join('')}</div>
    <div class="chips" id="site-chips"><button class="chip" data-site="all">모든 사이트</button>${sites
      .map((s) => `<button class="chip" data-site="${s.id}"><i class="dot site-dot-${s.id}"></i>${esc(s.name)}</button>`)
      .join('')}</div>
  </div>
  <div class="card-grid" id="cards"></div>`;

  const draw = () => {
    const q = state.q.trim();
    const rows = sortByUrgency(
      list.filter((c) =>
        (state.phase === 'all' || c.phase.id === state.phase) &&
        (state.site === 'all' || c.site === state.site) &&
        (!q || `${c.name} ${c.region} ${c.offer}`.includes(q))),
    );
    root.querySelectorAll('[data-phase]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.phase === state.phase));
    root.querySelectorAll('[data-site]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.site === state.site));
    root.querySelector('#count').textContent = `${rows.length}건`;
    root.querySelector('#cards').innerHTML = rows.length
      ? rows.map((c) => campaignCard(c, sites)).join('')
      : emptyState('조건에 맞는 캠페인이 없어요.');
  };

  root.querySelector('#phase-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-phase]'); if (!b) return; state.phase = b.dataset.phase; draw();
  });
  root.querySelector('#site-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-site]'); if (!b) return; state.site = b.dataset.site; draw();
  });
  root.querySelector('#q').addEventListener('input', (e) => { state.q = e.target.value; draw(); });
  draw();
}
