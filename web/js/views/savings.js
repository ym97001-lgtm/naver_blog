// 절약: how much the campaigns saved me, by spending group and period. A saving is the value
// of what I received (offer amount, or the amount I typed). It counts on the visit day.
import { icon } from '../icons.js';
import { esc, todayISO, fmtMDW, savedValue, KINDS, kindOf, savedOn, offerValue } from '../model.js';
import { secHead, emptyState } from '../components.js';

const won = (n) => `${n.toLocaleString()}원`;
const man = (n) => (n >= 10000 ? `${Math.round(n / 1000) / 10}만원` : won(n));
const KIND_LABEL = Object.fromEntries(KINDS);
const KIND_IC = { food: 'meal', culture: 'activity', beauty: 'beauty', etc: 'gift' };

const pad = (n) => String(n).padStart(2, '0');
function monthRange(offset) {
  const t = new Date(`${todayISO()}T00:00:00`);
  const a = new Date(t.getFullYear(), t.getMonth() + offset, 1);
  const b = new Date(t.getFullYear(), t.getMonth() + offset + 1, 0);
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return [iso(a), iso(b)];
}
const PERIODS = [
  ['month', '이번 달', () => monthRange(0)],
  ['last', '지난 달', () => monthRange(-1)],
  ['year', '올해', () => [`${todayISO().slice(0, 4)}-01-01`, `${todayISO().slice(0, 4)}-12-31`]],
  ['all', '전체', () => ['', '']],
  ['range', '기간 선택', null],
];

const seg = (id, items, cur) => `<div class="seg" id="${id}" role="tablist">${items
  .map(([v, l, , n]) => `<button type="button" role="tab" class="seg-btn" data-v="${v}" aria-selected="${v === cur}"><span>${l}</span>${n != null ? `<b>${n}</b>` : ''}</button>`)
  .join('')}</div>`;

export function renderSavings(root, data, params) {
  const mine = data.list.filter((c) => c.stage);
  const p = params.get('p');
  const k = params.get('k');
  const state = {
    period: PERIODS.some((x) => x[0] === p) ? p : 'month',
    kind: KINDS.some((x) => x[0] === k) ? k : 'all',
    from: params.get('from') || '',
    to: params.get('to') || '',
  };

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Savings</p><h1 class="page-title"><em>Savings</em><span>절약</span></h1>
    <p class="muted small">체험단으로 받은 체험권의 가치를 모았어요. 방문일 기준이고, 방문일이 없으면 리뷰 시작일로 셈해요.</p></header>
  <div class="filters sv-filters">
    <div id="sv-period"></div>
    <div class="sv-range" id="sv-range">
      <label class="field-wrap"><span class="lbl">부터</span><input type="date" id="sv-from"></label>
      <label class="field-wrap"><span class="lbl">까지</span><input type="date" id="sv-to"></label>
    </div>
    <div id="sv-kind"></div>
  </div>
  <div id="sv-body"></div>`;
  root.querySelector('#sv-from').value = state.from;
  root.querySelector('#sv-to').value = state.to;

  const draw = () => {
    const [from, to] = state.period === 'range' ? [state.from, state.to] : PERIODS.find((p) => p[0] === state.period)[2]();
    const inPeriod = mine.filter((c) => {
      const d = savedOn(c);
      return (!from || (d && d >= from)) && (!to || (d && d <= to));
    });
    const rows = inPeriod.filter((c) => state.kind === 'all' || kindOf(c) === state.kind);
    root.querySelector('#sv-period').innerHTML = seg('sv-p', PERIODS, state.period);
    root.querySelector('#sv-range').hidden = state.period !== 'range';
    const count = (k) => inPeriod.filter((c) => k === 'all' || kindOf(c) === k).length;
    root.querySelector('#sv-kind').innerHTML = seg('sv-k', [['all', '전체', null, count('all')], ...KINDS.map(([k, l]) => [k, l, null, count(k)])], state.kind);
    root.querySelector('#sv-body').innerHTML = body(rows, inPeriod, state, mine);
    root.querySelectorAll('#sv-body .reveal').forEach((el) => el.classList.add('in'));
  };

  const keepHash = () => {
    const p = new URLSearchParams({ p: state.period });
    if (state.kind !== 'all') p.set('k', state.kind);
    if (state.period === 'range') { p.set('from', state.from); p.set('to', state.to); }
    history.replaceState(null, '', `#savings?${p}`);
  };
  // Listen on the filters, not on root: root is the shared <main> and outlives this view.
  root.querySelector('.sv-filters').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (!b) return;
    if (b.closest('#sv-p')) state.period = b.dataset.v;
    if (b.closest('#sv-k')) state.kind = b.dataset.v;
    keepHash();
    draw();
  });
  root.querySelector('#sv-from').addEventListener('change', (e) => { state.from = e.target.value; keepHash(); draw(); });
  root.querySelector('#sv-to').addEventListener('change', (e) => { state.to = e.target.value; keepHash(); draw(); });
  draw();
}

function body(rows, inPeriod, state, mine) {
  const total = rows.reduce((s, c) => s + savedValue(c), 0);
  const done = rows.filter((c) => c.stage === 'write' || c.stage === 'posted');
  const doneSum = done.reduce((s, c) => s + savedValue(c), 0);
  const unknown = rows.filter((c) => !savedValue(c));
  return `
  <section class="panel sv-hero reveal">
    <p class="plan-k">${state.kind === 'all' ? '전체 유형' : KIND_LABEL[state.kind]}에서 아낀 금액</p>
    <p class="sv-total">${total.toLocaleString()}<small>원</small></p>
    <ul class="sv-sub">
      <li>${icon('check', 14)}다녀온 곳 ${done.length}곳 <b>${won(doneSum)}</b></li>
      <li>${icon('calendar', 14)}다녀올 곳 ${rows.length - done.length}곳 <b>${won(total - doneSum)}</b></li>
      ${unknown.length ? `<li class="sv-warn">${icon('alert', 14)}금액이 안 적힌 곳 ${unknown.length}곳은 아래에서 금액을 넣어 주세요</li>` : ''}
    </ul>
  </section>
  ${state.kind === 'all' ? kindBars(inPeriod) : ''}
  ${monthBars(mine.filter((c) => state.kind === 'all' || kindOf(c) === state.kind))}
  <section class="block">${secHead(3, 'Ledger', '체험별 금액', `<span class="count-pill">${rows.length}곳</span>`)}
    ${rows.length ? ledgerTable(rows) : emptyState('이 기간에 선정된 체험이 없어요.')}
  </section>`;
}

/** Share of each spending group: one hue, length = amount, label carries identity. */
function kindBars(list) {
  const sums = KINDS.map(([k, l]) => ({ k, l, n: list.filter((c) => kindOf(c) === k).length, v: list.filter((c) => kindOf(c) === k).reduce((s, c) => s + savedValue(c), 0) }));
  const max = Math.max(1, ...sums.map((s) => s.v));
  return `<section class="block">${secHead(1, 'By kind', '유형별')}
    <ul class="hbars reveal">${sums.map((s) => `<li title="${s.l} ${won(s.v)} (${s.n}곳)">
      <span class="hb-k">${icon(KIND_IC[s.k], 15)}${s.l}</span>
      <span class="hb-track"><i style="width:${(s.v / max) * 100}%"></i></span>
      <b class="hb-v">${man(s.v)}</b><small class="hb-n">${s.n}곳</small></li>`).join('')}</ul>
  </section>`;
}

/** Last 12 months, single series: no legend, value shown on hover and above non-zero bars. */
function monthBars(list) {
  const months = [];
  for (let i = -11; i <= 0; i++) months.push(monthRange(i)[0].slice(0, 7));
  const sums = months.map((m) => list.filter((c) => savedOn(c).startsWith(m)).reduce((s, c) => s + savedValue(c), 0));
  const max = Math.max(1, ...sums);
  const now = todayISO().slice(0, 7);
  return `<section class="block">${secHead(2, 'By month', '월별 (최근 12개월)')}
    <div class="vbars reveal" role="img" aria-label="월별 절약 금액">${months.map((m, i) => `<div class="vb${m === now ? ' is-now' : ''}" title="${Number(m.slice(5))}월 ${won(sums[i])}">
      <span class="vb-v">${sums[i] ? man(sums[i]) : ''}</span>
      <span class="vb-track"><i style="height:${(sums[i] / max) * 100}%"></i></span>
      <span class="vb-m">${Number(m.slice(5))}월</span></div>`).join('')}</div>
    <table class="sr-only"><tr><th>월</th><th>금액</th></tr>${months.map((m, i) => `<tr><td>${m}</td><td>${sums[i]}</td></tr>`).join('')}</table>
  </section>`;
}

function ledgerTable(rows) {
  const sorted = [...rows].sort((a, b) => savedOn(b).localeCompare(savedOn(a)));
  return `<ul class="sv-list reveal">${sorted.map((c) => {
    const fromOffer = offerValue(c.offer);
    return `<li>
      <span class="sv-main"><button type="button" class="sv-name" data-open="${esc(c.key)}">${esc(c.name)}</button>
        <small>${icon(KIND_IC[kindOf(c)], 12)}${KIND_LABEL[kindOf(c)]}<span>${savedOn(c) ? fmtMDW(savedOn(c)) : '날짜 없음'}</span>${c.stage === 'write' || c.stage === 'posted' ? '<span>다녀옴</span>' : ''}</small>
        <small class="sv-offer">${esc(c.offer)}</small></span>
      <label class="field-wrap sv-amt"><span class="sr-only">${esc(c.name)} 금액</span>
        <input type="number" inputmode="numeric" min="0" step="1000" data-key="${esc(c.key)}" data-field="value" value="${c.rec.value || ''}" placeholder="${fromOffer || '금액'}"><span class="lbl">원</span></label>
    </li>`;
  }).join('')}</ul>`;
}
