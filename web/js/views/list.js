import { icon } from '../icons.js';
import { esc, sortByUrgency, matches } from '../model.js';
import { campaignCard, emptyState, secHead } from '../components.js';
import { mountSearch } from '../search.js';

// Where each campaign stands for me, in the order I work through them.
const TYPES = [
  { id: 'applied', ko: '신청한 곳', en: 'Applied', ic: 'send', fits: (c) => c.phase.id === 'waiting' },
  { id: 'selected', ko: '선정된 곳', en: 'Selected', ic: 'gift', fits: (c) => c.stage === 'plan' || c.stage === 'visit' },
  { id: 'visited', ko: '다녀온 곳', en: 'Visited', ic: 'pen', fits: (c) => c.stage === 'write' },
  { id: 'done', ko: '리뷰 완료', en: 'Done', ic: 'check', fits: (c) => c.phase.id === 'done' },
  { id: 'missed', ko: '발표 지남', en: 'Missed', ic: 'clock', fits: (c) => c.phase.id === 'missed' },
];
const typeOf = (c) => TYPES.find((t) => t.fits(c))?.id || 'missed';
// Old links (#list?phase=waiting) still land on the right tab.
const ALIAS = { waiting: 'applied', open: 'applied', closed: 'applied', review: 'selected' };

function select(id, label, ic, options, value) {
  return `<label class="select">${icon(ic, 18)}<span class="sr-only">${label}</span>
    <select id="${id}" aria-label="${label}">${options
      .map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`)
      .join('')}</select>${icon('chevronDown', 16, 'select-caret')}</label>`;
}

export function renderList(root, data, params) {
  const { list, sites } = data;
  const asked = params.get('type') || params.get('phase') || 'all';
  const state = {
    type: ALIAS[asked] || (TYPES.some((t) => t.id === asked) ? asked : 'all'),
    closedOnly: params.get('phase') === 'closed',
    site: params.get('site') || 'all',
    q: params.get('q') || '',
  };

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Every campaign</p><h1 class="page-title"><em>Index</em><span>목록</span><span class="count-pill" id="count"></span></h1></header>
  <div class="filters">
    <div class="seg" id="seg" role="tablist" aria-label="유형"></div>
    <div id="list-search"></div>
    <div class="filter-row">
      ${select('site', '사이트', 'external', [['all', '모든 사이트'], ...sites.map((s) => [s.id, s.name])], state.site)}
      <label class="toggle-pill seg-sub" id="closed-wrap"><input type="checkbox" id="closed"${state.closedOnly ? ' checked' : ''}>${icon('flag', 15)}모집 마감만</label>
    </div>
  </div>
  <div id="cards"></div>`;

  const grid = (rows) => `<div class="card-grid">${rows.map((c) => campaignCard(c, sites)).join('')}</div>`;

  const draw = () => {
    const q = state.q.trim();
    const pool = list.filter((c) => (state.site === 'all' || c.site === state.site) && (!q || matches(c, q)));
    const byType = Object.fromEntries(TYPES.map((t) => [t.id, []]));
    for (const c of pool) byType[typeOf(c)].push(c);
    byType.applied = byType.applied.filter((c) => !state.closedOnly || c.phase.closed);

    root.querySelector('#seg').innerHTML = [{ id: 'all', ko: '전체', ic: 'list' }, ...TYPES]
      .map((t) => {
        const n = t.id === 'all' ? TYPES.reduce((s, x) => s + byType[x.id].length, 0) : byType[t.id].length;
        return `<button type="button" role="tab" class="seg-btn" data-type="${t.id}" aria-selected="${state.type === t.id}">${icon(t.ic, 15)}<span>${t.ko}</span><b>${n}</b></button>`;
      })
      .join('');
    root.querySelector('#closed-wrap').hidden = !(state.type === 'applied' || state.type === 'all');
    root.querySelector('#closed-wrap').classList.toggle('on', state.closedOnly);

    const shown = state.type === 'all' ? TYPES : TYPES.filter((t) => t.id === state.type);
    const total = shown.reduce((s, t) => s + byType[t.id].length, 0);
    root.querySelector('#count').textContent = `${total}건`;
    if (!total) { root.querySelector('#cards').innerHTML = emptyState('조건에 맞는 캠페인이 없어요.'); return; }
    // "전체" shows every type as its own section so the kinds never mix.
    root.querySelector('#cards').innerHTML = state.type === 'all'
      ? shown.filter((t) => byType[t.id].length).map((t, i) => `<section class="block type-group">
          ${secHead(i + 1, t.en, t.ko, `<span class="count-pill">${byType[t.id].length}곳</span>`)}${grid(sortByUrgency(byType[t.id]))}</section>`).join('')
      : grid(sortByUrgency(byType[state.type]));
    root.querySelectorAll('#cards .reveal').forEach((el) => el.classList.add('in'));
  };

  const keepHash = () => {
    const p = new URLSearchParams();
    if (state.type !== 'all') p.set('type', state.type);
    if (state.site !== 'all') p.set('site', state.site);
    history.replaceState(null, '', `#list${p.toString() ? `?${p}` : ''}`);
  };

  // Typing filters the cards below, so no extra dropdown here.
  mountSearch(root.querySelector('#list-search'), () => data, {
    value: state.q,
    dropdown: false,
    placeholder: '목록에서 찾기',
    onInput: (q) => { state.q = q; draw(); },
  });
  root.querySelector('#seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    state.type = b.dataset.type;
    keepHash();
    draw();
  });
  root.querySelector('#site').addEventListener('change', (e) => { state.site = e.target.value; keepHash(); draw(); });
  root.querySelector('#closed').addEventListener('change', (e) => { state.closedOnly = e.target.checked; draw(); });
  draw();
}
