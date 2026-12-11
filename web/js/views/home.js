import { icon } from '../icons.js';
import { esc, fmtMDW, todayISO, daysBetween, sortByUrgency, eventsOf, dLabel } from '../model.js';
import { catTile, siteBadge, ddayChip, steps } from '../components.js';
import { takeRefreshNote } from '../refresh-note.js';

function statTile({ ic, label, value, hint, tone, href }) {
  return `<a class="stat stat-${tone}" href="${href}">
    <span class="stat-ic">${icon(ic, 22)}</span>
    <span class="stat-num">${value}</span>
    <span class="stat-label">${label}</span>
    <span class="stat-hint">${hint}</span>
  </a>`;
}

function goCard(c, sites) {
  return `<article class="go-card">
    <div class="go-top">${catTile(c.category, 'lg')}
      <div><div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region)}</span></div>
      <h3 class="card-title">${esc(c.name)}</h3></div>${ddayChip(c)}</div>
    <p class="offer">${icon('gift', 15)}<span>${esc(c.offer)}</span></p>
    ${steps(c)}
    <div class="go-actions">
      <a class="link-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address || c.name)}" target="_blank" rel="noopener">${icon('map', 15)} 지도</a>
      <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)} 캠페인</a>
    </div>
  </article>`;
}

function weekAgenda(list) {
  const today = todayISO();
  const events = list
    .flatMap(eventsOf)
    .filter((e) => { const d = daysBetween(today, e.date); return d >= 0 && d <= 7; })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!events.length) return '<p class="muted">7일 안에 예정된 일정이 없어요.</p>';
  // Group same-day announcements so 20 shops on one day become one row.
  const groups = new Map();
  for (const e of events) {
    const k = `${e.date}|${e.kind}`;
    if (!groups.has(k)) groups.set(k, { ...e, names: [] });
    groups.get(k).names.push(e.c.name);
  }
  return `<ul class="agenda">${[...groups.values()]
    .map((g) => `<li class="agenda-row ev-${g.kind}">
      <span class="agenda-date"><b>${fmtMDW(g.date)}</b><small>${dLabel(daysBetween(today, g.date))}</small></span>
      <span class="agenda-dot"></span>
      <span class="agenda-body"><b>${g.label} ${g.names.length > 1 ? `${g.names.length}건` : ''}</b>
      <small>${esc(g.names.slice(0, 4).join(', '))}${g.names.length > 4 ? ` 외 ${g.names.length - 4}` : ''}</small></span>
    </li>`)
    .join('')}</ul>`;
}

export function renderHome(root, { list, sites, updatedAt }) {
  const note = takeRefreshNote();
  const count = (id) => list.filter((c) => c.phase.id === id).length;
  const go = sortByUrgency(list.filter((c) => c.phase.id === 'review'));
  const urgent = go.filter((c) => c.dday <= 3).length;
  const siteCounts = sites.map((s) => ({ ...s, n: list.filter((c) => c.site === s.id && c.phase.id !== 'missed').length }));

  root.innerHTML = `
  <section class="hero">
    <div>
      <p class="eyebrow">공뚜니의 먹짱일기</p>
      <h1>체험단 현황판</h1>
      <p class="muted small">${icon('sync', 14)} ${esc(updatedAt || '-')} 기준 · 신청한 캠페인만 표시</p>
    </div>
    <div class="hero-actions">
      <button type="button" class="refresh-btn" data-action="refresh">${icon('sync', 16)}<span>새로고침</span></button>
      ${note ? `<p class="refresh-note" role="status">${esc(note)}</p>` : ''}
    </div>
  </section>

  <section class="stats">
    ${statTile({ ic: 'pen', label: '가야 할 곳', value: count('review'), hint: urgent ? `마감 임박 ${urgent}` : '선정됨', tone: 'teal', href: '#list?phase=review' })}
    ${statTile({ ic: 'bell', label: '발표 대기', value: count('waiting'), hint: '모집 마감', tone: 'amber', href: '#list?phase=waiting' })}
    ${statTile({ ic: 'send', label: '모집중', value: count('open'), hint: '신청 완료', tone: 'blue', href: '#list?phase=open' })}
    ${statTile({ ic: 'check', label: '리뷰 완료', value: count('done'), hint: '등록함', tone: 'gray', href: '#list?phase=done' })}
  </section>

  <section class="panel">
    <header class="panel-head"><h2>${icon('map', 18)} 가야 할 곳</h2></header>
    ${go.length ? `<div class="go-grid">${go.map((c) => goCard(c, sites)).join('')}</div>` : '<p class="muted">아직 선정된 캠페인이 없어요.</p>'}
  </section>

  <section class="panel">
    <header class="panel-head"><h2>${icon('calendar', 18)} 이번 주 일정</h2><a href="#calendar" class="more">달력 ${icon('chevronRight', 14)}</a></header>
    ${weekAgenda(list)}
  </section>

  <section class="panel">
    <header class="panel-head"><h2>${icon('external', 18)} 체험단 사이트</h2></header>
    <div class="site-grid">${siteCounts
      .map((s) => `<a class="site-tile site-${s.id}" href="${esc(s.myPage)}" target="_blank" rel="noopener">
        <span class="site-mark">${esc(s.short)}</span>
        <span><b>${esc(s.name)}</b><small>진행 ${s.n}건 · 내 캠페인 열기</small></span>${icon('external', 16)}
      </a>`)
      .join('')}</div>
  </section>`;
}
