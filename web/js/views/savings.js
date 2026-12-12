// 절약: how much the campaigns saved me, by spending group and period. Only places I went to
// count as saved, net of what I paid on top; places still ahead are an expected saving, apart.
// A saving is the value of what I received (offer amount, or the amount I typed), on the visit day.
import { icon } from '../icons.js';
import { esc, todayISO, fmtMDW, savedValue, netSaved, wentThere, KINDS, kindOf, savedOn, offerValue } from '../model.js';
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
    <p class="muted small">다녀온 곳만 아낀 금액에 넣고, 체험권 가치에서 내가 더 낸 돈을 빼요. 아직 안 간 곳은 예상 절약으로 따로 보여요. 방문일 기준이고, 방문일이 없으면 리뷰 시작일로 셈해요.</p></header>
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
  const went = rows.filter(wentThere);
  const ahead = rows.filter((c) => !wentThere(c));
  const gross = went.reduce((s, c) => s + savedValue(c), 0);
  const extra = went.reduce((s, c) => s + (c.rec.extra || 0), 0);
  const net = went.reduce((s, c) => s + netSaved(c), 0);
  const expected = ahead.reduce((s, c) => s + savedValue(c), 0);
  const unknown = rows.filter((c) => !savedValue(c));
  return `
  <div class="sv-top">
    <section class="panel sv-hero reveal">
      <p class="plan-k">${state.kind === 'all' ? '' : `${KIND_LABEL[state.kind]}, `}다녀와서 실제로 아낀 금액</p>
      <p class="sv-total">${net.toLocaleString()}<small>원</small></p>
      <ul class="sv-sub">
        <li>${icon('check', 14)}다녀온 곳 ${went.length}곳 체험권 <b>${won(gross)}</b></li>
        ${extra ? `<li>${icon('wallet', 14)}내가 더 낸 돈 <b>${won(extra)}</b> 뺐어요</li>` : went.length ? `<li>${icon('wallet', 14)}메뉴를 더 시켜 돈을 냈다면 아래에 적어 주세요</li>` : ''}
      </ul>
    </section>
    <section class="panel sv-ahead reveal">
      <p class="plan-k">예상 절약 (아직 안 간 곳)</p>
      <p class="sv-total sm">${expected.toLocaleString()}<small>원</small></p>
      <ul class="sv-sub"><li>${icon('calendar', 14)}다녀올 곳 ${ahead.length}곳</li></ul>
    </section>
  </div>
  ${unknown.length ? `<p class="sv-warn-box reveal">${icon('alert', 15)}<span>금액이 안 적힌 곳 ${unknown.length}곳은 0원으로 셈하고 있어요. 아래 목록 맨 위에서 금액을 넣어 주세요.</span></p>` : ''}
  ${state.kind === 'all' ? kindBars(inPeriod.filter(wentThere)) : ''}
  ${monthBars(mine.filter((c) => wentThere(c) && (state.kind === 'all' || kindOf(c) === state.kind)))}
  <section class="block">${secHead(3, 'Ledger', '다녀온 곳', `<span class="count-pill">${went.length}곳</span>`)}
    ${went.length ? ledgerTable(went, true) : emptyState('이 기간에 다녀온 곳이 아직 없어요.')}
  </section>
  <section class="block">${secHead(4, 'Ahead', '다녀올 곳 (예상)', `<span class="count-pill">${ahead.length}곳</span>`)}
    ${ahead.length ? ledgerTable(ahead, false) : emptyState('이 기간에 다녀올 곳이 없어요.')}
  </section>`;
}

/** Share of each spending group (places I went to, net): one hue, length = amount, label carries identity. */
function kindBars(list) {
  const sums = KINDS.map(([k, l]) => ({ k, l, n: list.filter((c) => kindOf(c) === k).length, v: list.filter((c) => kindOf(c) === k).reduce((s, c) => s + netSaved(c), 0) }));
  const max = Math.max(1, ...sums.map((s) => s.v));
  return `<section class="block">${secHead(1, 'By kind', '유형별 (다녀온 곳)')}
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
  const sums = months.map((m) => list.filter((c) => savedOn(c).startsWith(m)).reduce((s, c) => s + netSaved(c), 0));
  const max = Math.max(1, ...sums);
  const now = todayISO().slice(0, 7);
  return `<section class="block">${secHead(2, 'By month', '월별 실제 절약 (최근 12개월)')}
    <div class="vbars reveal" role="img" aria-label="월별 실제 절약 금액">${months.map((m, i) => `<div class="vb${m === now ? ' is-now' : ''}" title="${Number(m.slice(5))}월 ${won(sums[i])}">
      <span class="vb-v">${sums[i] ? man(sums[i]) : ''}</span>
      <span class="vb-track"><i style="height:${(sums[i] / max) * 100}%"></i></span>
      <span class="vb-m">${Number(m.slice(5))}월</span></div>`).join('')}</div>
    <table class="sr-only"><tr><th>월</th><th>금액</th></tr>${months.map((m, i) => `<tr><td>${m}</td><td>${sums[i]}</td></tr>`).join('')}</table>
  </section>`;
}

/** Rows with no amount first (they count as 0 until filled), then newest first. */
function ledgerTable(rows, went) {
  const sorted = [...rows].sort((a, b) => (savedValue(a) ? 1 : 0) - (savedValue(b) ? 1 : 0) || savedOn(b).localeCompare(savedOn(a)));
  return `<ul class="sv-list reveal">${sorted.map((c) => {
    const fromOffer = offerValue(c.offer);
    const k = esc(c.key);
    const none = !savedValue(c);
    return `<li class="${went ? 'is-went' : ''}${none ? ' is-unpriced' : ''}">
      <span class="sv-main"><button type="button" class="sv-name" data-open="${k}">${esc(c.name)}</button>
        <small>${icon(KIND_IC[kindOf(c)], 12)}${KIND_LABEL[kindOf(c)]}<span>${savedOn(c) ? fmtMDW(savedOn(c)) : '날짜 없음'}</span>${none ? '<span class="sv-flag">금액 미입력</span>' : ''}${went && savedValue(c) ? `<span>순 절약 ${won(netSaved(c))}</span>` : ''}</small>
        <small class="sv-offer">${esc(c.offer)}</small></span>
      <span class="sv-inputs">
        <label class="field-wrap sv-amt"><span class="lbl">체험권</span><span class="sr-only">${esc(c.name)} 체험권 금액</span>
          <input type="text" inputmode="numeric" data-key="${k}" data-field="value" value="${c.rec.value || ''}" placeholder="${fromOffer ? fromOffer.toLocaleString() : '금액 입력'}"><span class="lbl">원</span></label>
        ${went ? `<label class="field-wrap sv-amt"><span class="lbl">더 낸 돈</span><span class="sr-only">${esc(c.name)}에서 내가 더 낸 돈</span>
          <input type="text" inputmode="numeric" data-key="${k}" data-field="extra" value="${c.rec.extra || ''}" placeholder="0"><span class="lbl">원</span></label>` : ''}
      </span>
    </li>`;
  }).join('')}</ul>`;
}
