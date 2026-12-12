import { icon } from '../icons.js';
import { esc, fmtMD, fmtMDW, fmtKo, todayISO, daysBetween, sortByUrgency, eventsOf, dLabel } from '../model.js';
import { thumb, siteBadge, ddayChip, offerList, visitButton } from '../components.js';
import { mountSearch } from '../search.js';
import { takeRefreshNote } from '../refresh-note.js';

function statTile({ ic, label, value, tone, href }) {
  return `<a class="stat stat-${tone}" href="${href}">
    <span class="stat-ic">${icon(ic, 22)}</span>
    <span class="stat-num">${value}</span>
    <span class="stat-label">${label}</span>
  </a>`;
}

function photoStrip(c) {
  if (!c.photos.length) return '';
  return `<div class="photo-strip">${c.photos
    .slice(0, 4)
    .map((src) => `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`)
    .join('')}</div>`;
}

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
      ${offerList(c, 2)}
      <ul class="facts">
        <li>${icon('clock', 15)}<span>리뷰 마감</span><b>${fmtMDW(c.reviewEnd)}</b></li>
      </ul>
      <div class="go-actions">
        ${visitButton(c)}
        <a class="link-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address || c.name)}" target="_blank" rel="noopener">${icon('map', 15)}지도</a>
        <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)}캠페인</a>
      </div>
    </div>
  </article>`;
}

const KIND_IC = { visit: 'pin', deadline: 'clock', announce: 'bell' };

function weekAgenda(list) {
  const today = todayISO();
  const events = list
    .flatMap(eventsOf)
    .filter((e) => { const d = daysBetween(today, e.date); return d >= 0 && d <= 7; })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!events.length) return `<p class="muted">${icon('calendar', 16)} 7일 안에 예정된 일정이 없어요.</p>`;
  // Same-day announcements are folded into one row; the shop names open as a list.
  const groups = new Map();
  for (const e of events) {
    const k = `${e.date}|${e.kind}`;
    if (!groups.has(k)) groups.set(k, { ...e, items: [] });
    groups.get(k).items.push(e.c);
  }
  return `<ul class="agenda">${[...groups.values()]
    .map((g) => {
      const names = g.items.map((c) => `<li><button type="button" data-open="${esc(c.key)}">${esc(c.name)}</button></li>`).join('');
      const body = g.items.length === 1
        ? `<b>${g.label}</b><ul class="agenda-names">${names}</ul>`
        : `<details><summary><b>${g.label} ${g.items.length}건</b><span class="muted small">펼쳐 보기</span></summary><ul class="agenda-names">${names}</ul></details>`;
      return `<li class="agenda-row ev-${g.kind}">
        <span class="agenda-date"><b>${fmtMDW(g.date)}</b><small>${dLabel(daysBetween(today, g.date))}</small></span>
        <span class="agenda-ic">${icon(KIND_IC[g.kind], 16)}</span>
        <div class="agenda-body">${body}</div>
      </li>`;
    })
    .join('')}</ul>`;
}

export function renderHome(root, data) {
  const { list, sites, updatedAt } = data;
  const note = takeRefreshNote();
  const count = (id) => list.filter((c) => c.phase.id === id).length;
  const go = sortByUrgency(list.filter((c) => c.phase.id === 'review'));
  const siteCounts = sites.map((s) => ({ ...s, n: list.filter((c) => c.site === s.id && c.phase.id !== 'missed').length }));

  root.innerHTML = `
  <section class="hero">
    <div class="hero-text">
      <p class="eyebrow">공뚜니의 먹짱일기</p>
      <h1>체험단 현황판</h1>
      <p class="hero-meta">${icon('calendar', 14)}<span>${fmtKo(todayISO())}</span></p>
      <p class="hero-meta">${icon('sync', 14)}<span>${esc(fmtMD(updatedAt))} 업데이트</span></p>
    </div>
    <div class="hero-actions">
      <button type="button" class="refresh-btn" data-action="refresh">${icon('sync', 16)}새로고침</button>
      ${note ? `<p class="refresh-note" role="status">${esc(note)}</p>` : ''}
    </div>
    <div class="hero-search" id="home-search"></div>
  </section>

  <div class="stats">
    ${statTile({ ic: 'pin', label: '가야 할 곳', value: go.length, tone: 'teal', href: '#mine' })}
    ${statTile({ ic: 'bell', label: '발표 대기', value: count('waiting'), tone: 'amber', href: '#list?phase=waiting' })}
    ${statTile({ ic: 'send', label: '모집중', value: count('open'), tone: 'blue', href: '#list?phase=open' })}
    ${statTile({ ic: 'check', label: '리뷰 완료', value: count('done'), tone: 'gray', href: '#mine' })}
  </div>

  <section class="panel">
    <div class="panel-head"><h2>${icon('pin', 20)}가야 할 곳</h2><a class="more" href="#mine">내 체험 관리${icon('chevronRight', 16)}</a></div>
    ${go.length ? `<div class="go-grid">${go.map((c) => goCard(c, sites)).join('')}</div>` : `<p class="muted">${icon('pin', 16)} 아직 선정된 곳이 없어요.</p>`}
  </section>

  <section class="panel">
    <div class="panel-head"><h2>${icon('calendar', 20)}이번 주 일정</h2><a class="more" href="#calendar">달력${icon('chevronRight', 16)}</a></div>
    ${weekAgenda(list)}
  </section>

  <section class="panel">
    <div class="panel-head"><h2>${icon('external', 20)}체험단 사이트</h2></div>
    <div class="site-grid">${siteCounts
      .map((s) => `<a class="site-tile site-${s.id}" href="${esc(s.myPage)}" target="_blank" rel="noopener">
        <span class="site-mark">${esc(s.short)}</span>
        <span class="site-text"><b>${esc(s.name)}</b><small>진행 중 ${s.n}건</small></span>${icon('external', 16)}
      </a>`)
      .join('')}</div>
  </section>`;

  mountSearch(root.querySelector('#home-search'), () => data, {
    size: 'lg',
    placeholder: '찾고 싶은 가게나 날짜를 입력하세요',
  });
}
