import { icon } from '../icons.js';
import { esc, fmtMD, fmtMDW, fmtKo, todayISO, daysBetween, sortByUrgency, eventsOf, dLabel, fmtTime } from '../model.js';
import { thumb, siteBadge, ddayChip, offerList, planButton, stageChip, rulesList, naverMapUrl, secHead } from '../components.js';
import { mountSearch } from '../search.js';
import { takeRefreshNote } from '../refresh-note.js';
import { todayTasks } from '../tasks.js';

function statTile({ ic, label, value, tone, href, sub }) {
  return `<a class="stat stat-${tone}" href="${href}">
    <span class="stat-ic">${icon(ic, 20)}</span>
    <span class="stat-num">${value}</span>
    <span class="stat-label">${label}${sub ? `<small>${sub}</small>` : ''}</span>
  </a>`;
}

const photoStrip = (c) => (c.photos.length
  ? `<div class="photo-strip">${c.photos.slice(0, 3).map((src) => `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`).join('')}</div>`
  : '');

function goCard(c, sites) {
  return `<article class="go-card" data-peek="${esc(c.key)}">
    ${photoStrip(c)}
    <div class="go-body">
      <div class="go-top">${thumb(c, 'lg')}
        <div class="go-head">
          <div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region)}</span></div>
          <button type="button" class="card-title" data-open="${esc(c.key)}">${esc(c.name)}</button>
        </div>
        ${ddayChip(c)}
      </div>
      <div class="chip-row">${stageChip(c)}<span class="phase-sub">리뷰 마감 ${fmtMDW(c.reviewEnd)}</span></div>
      ${offerList(c, 2)}
      ${rulesList(c, 2)}
      <div class="go-actions">
        ${planButton(c)}
        <a class="link-btn" href="${esc(naverMapUrl(c))}" target="_blank" rel="noopener">${icon('map', 15)}지도</a>
        <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)}캠페인</a>
      </div>
    </div>
  </article>`;
}

const TASK_IC = { book: 'phone', today: 'pin', overdue: 'bell', write: 'pen', submit: 'send', announce: 'bell' };

function taskAction(t) {
  const k = esc(t.c.key);
  switch (t.kind) {
    case 'book': return `<button type="button" class="link-btn" data-copy="booking" data-key="${k}">${icon('copy', 14)}예약 문자</button><button type="button" class="link-btn" data-plan="${k}">${icon('calendar', 14)}일정</button>`;
    case 'today': return `<a class="link-btn" href="${esc(naverMapUrl(t.c))}" target="_blank" rel="noopener">${icon('map', 14)}길찾기</a><button type="button" class="link-btn" data-plan="${k}">${icon('clock', 14)}지침</button>`;
    case 'overdue': return `<button type="button" class="link-btn primary" data-mark="visited" data-key="${k}">${icon('check', 14)}다녀왔어요</button><button type="button" class="link-btn" data-plan="${k}">날짜 바꾸기</button>`;
    case 'write': return `<button type="button" class="link-btn" data-copy="info" data-key="${k}">${icon('note', 14)}글 준비 메모</button><button type="button" class="link-btn" data-open="${k}">${icon('check', 14)}체크리스트</button>`;
    case 'submit': return `<a class="link-btn" href="${esc(t.c.url)}" target="_blank" rel="noopener">${icon('external', 14)}사이트</a><button type="button" class="link-btn primary" data-mark="submitted" data-key="${k}">${icon('check', 14)}등록 완료</button>`;
    default: return `<a class="link-btn" href="#list?phase=waiting">${icon('list', 14)}목록</a>`;
  }
}

function taskList(list) {
  const tasks = todayTasks(list);
  if (!tasks.length) return `<p class="calm">${icon('check', 18)}<span>지금 할 일이 없어요. 새 선정 소식을 기다리는 중이에요.</span></p>`;
  return `<ol class="tasks">${tasks.map((t, i) => `<li class="task task-${t.kind} reveal" style="--i:${i}">
    <span class="task-ic">${icon(TASK_IC[t.kind], 18)}</span>
    <div class="task-main">
      <b>${esc(t.title)}</b>
      <span class="task-name">${t.kind === 'announce' ? '' : esc(t.c.name)}</span>
      <span class="task-sub">${esc(t.sub)}</span>
    </div>
    <div class="task-act">${taskAction(t)}</div>
  </li>`).join('')}</ol>`;
}

const KIND_IC = { visit: 'pin', deadline: 'clock', announce: 'bell' };

function weekAgenda(list) {
  const today = todayISO();
  const events = list
    .flatMap(eventsOf)
    .filter((e) => { const d = daysBetween(today, e.date); return d >= 0 && d <= 7; })
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  if (!events.length) return `<p class="calm">${icon('calendar', 18)}<span>7일 안에 예정된 일정이 없어요.</span></p>`;
  // Same-day announcements are folded into one row; the shop names open as a list.
  const groups = new Map();
  for (const e of events) {
    const k = `${e.date}|${e.kind}`;
    if (!groups.has(k)) groups.set(k, { ...e, items: [] });
    groups.get(k).items.push(e);
  }
  return `<ul class="agenda">${[...groups.values()].map((g) => {
    const names = g.items.map((e) => `<li><button type="button" data-open="${esc(e.c.key)}">${e.time ? `<em>${fmtTime(e.time)}</em> ` : ''}${esc(e.c.name)}</button></li>`).join('');
    const body = g.items.length === 1
      ? `<b>${g.label}</b><ul class="agenda-names">${names}</ul>`
      : `<details><summary><b>${g.label} ${g.items.length}건</b><span class="muted small">펼쳐 보기</span></summary><ul class="agenda-names">${names}</ul></details>`;
    return `<li class="agenda-row ev-${g.kind}">
      <span class="agenda-date"><b>${fmtMDW(g.date)}</b><small>${dLabel(daysBetween(today, g.date))}</small></span>
      <span class="agenda-ic">${icon(KIND_IC[g.kind], 16)}</span>
      <div class="agenda-body">${body}</div>
    </li>`;
  }).join('')}</ul>`;
}

/** Won value written in an offer ("3만원", "약 10만원", "66000원"); 0 when there is none. */
function offerValue(offer) {
  const man = String(offer).match(/(\d+(?:\.\d+)?)\s*만\s*원/);
  if (man) return Number(man[1]) * 10000;
  const won = String(offer).match(/(\d{1,3}(?:,\d{3})+|\d{4,6})\s*원/);
  return won ? Number(won[1].replace(/,/g, '')) : 0;
}

function ledger(list) {
  const mine = list.filter((c) => c.stage);
  const priced = mine.map((c) => offerValue(c.offer)).filter(Boolean);
  const total = priced.reduce((a, b) => a + b, 0);
  const posted = mine.filter((c) => c.stage === 'posted').length;
  return `<div class="ledger reveal">
    <div><span class="ledger-num">${mine.length}</span><span class="ledger-k">선정된 체험</span></div>
    <div><span class="ledger-num">${total ? `${Math.round(total / 1000) / 10}` : '0'}<small>만원</small></span><span class="ledger-k">체험권 가치${priced.length < mine.length ? `<small>금액이 적힌 ${priced.length}곳 기준</small>` : ''}</span></div>
    <div><span class="ledger-num">${posted}</span><span class="ledger-k">리뷰 완료</span></div>
  </div>`;
}

function hero(data, note) {
  const photo = data.list.find((c) => c.phase.id === 'review' && c.photos.length)?.photos[0] || data.list.find((c) => c.photos.length)?.photos[0];
  return `<section class="hero" data-sec="0">
    <div class="hero-bar"><span class="micro">N°00 Food diary</span><span class="micro">${esc(fmtKo(todayISO()))}</span></div>
    <h1 class="display" aria-label="체험단 현황판"><span class="w"><span>Eat,</span></span> <span class="w"><span><em>write</em><i class="dot">.</i></span></span></h1>
    ${photo ? `<figure class="hero-photo"><img src="${esc(photo)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></figure>` : ''}
    <div class="hero-foot">
      <div class="hero-ko"><b>공뚜니의 체험단 현황판</b><span>${icon('sync', 13)}${esc(fmtMD(data.updatedAt))} 업데이트</span></div>
      <div class="hero-actions">
        <button type="button" class="refresh-btn" data-action="refresh">${icon('sync', 16)}새로고침</button>
        ${note ? `<p class="refresh-note" role="status">${esc(note)}</p>` : ''}
      </div>
    </div>
    <div class="hero-search" id="home-search"></div>
  </section>`;
}

export function renderHome(root, data) {
  const { list, sites } = data;
  const note = takeRefreshNote();
  const go = sortByUrgency(list.filter((c) => c.phase.id === 'review'));
  const waiting = list.filter((c) => c.phase.id === 'waiting');
  const closed = waiting.filter((c) => c.phase.closed).length;
  const nextAnn = waiting.map((c) => c.announce).filter(Boolean).sort()[0];

  root.innerHTML = `
  ${hero(data, note)}
  <div class="stats">
    ${statTile({ ic: 'pin', label: '가야 할 곳', value: go.filter((c) => c.stage === 'plan' || c.stage === 'visit').length, tone: 'teal', href: '#mine' })}
    ${statTile({ ic: 'bell', label: '발표 대기', value: waiting.length, tone: 'amber', href: '#list?phase=waiting', sub: nextAnn ? `가장 빠른 발표 ${fmtMDW(nextAnn)}<br>모집 마감 ${closed}곳` : '' })}
    ${statTile({ ic: 'pen', label: '리뷰 쓸 차례', value: list.filter((c) => c.stage === 'write').length, tone: 'blue', href: '#mine-write' })}
    ${statTile({ ic: 'check', label: '리뷰 완료', value: list.filter((c) => c.phase.id === 'done').length, tone: 'gray', href: '#mine-posted' })}
  </div>

  <section class="block" data-sec="1">${secHead(1, 'Today', '오늘 할 일')}${taskList(list)}</section>

  <section class="block" data-sec="2">${secHead(2, 'Next table', '가야 할 곳', `<a class="more" href="#mine">내 체험${icon('chevronRight', 16)}</a>`)}
    ${go.length ? `<div class="go-grid">${go.map((c) => goCard(c, sites)).join('')}</div>` : `<p class="calm">${icon('pin', 18)}<span>아직 선정된 곳이 없어요.</span></p>`}
  </section>

  <section class="block" data-sec="3">${secHead(3, 'This week', '이번 주 일정', `<a class="more" href="#calendar">달력${icon('chevronRight', 16)}</a>`)}
    <div class="panel reveal">${weekAgenda(list)}</div>
  </section>

  <section class="block" data-sec="4">${secHead(4, 'Ledger', '나의 체험 기록')}${ledger(list)}</section>`;

  mountSearch(root.querySelector('#home-search'), () => data, { size: 'lg', placeholder: '가게, 날짜, 체험권, 키워드로 찾기' });
}
