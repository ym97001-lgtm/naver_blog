import { icon, CATEGORY_LABEL } from './icons.js';
import { esc, fmtMD, fmtMDW, fmtTime, dLabel, offerLines, STAGES, visitOverdue } from './model.js';
import { riskFlags } from './risk.js';

export function siteBadge(siteId, sites) {
  const s = sites.find((x) => x.id === siteId);
  return `<span class="site-badge site-${esc(siteId)}">${esc(s ? s.name : siteId)}</span>`;
}

export function catTile(cat, size = 'md') {
  return `<span class="cat-tile cat-${cat} cat-${size}" title="${CATEGORY_LABEL[cat] || ''}">${icon(cat, size === 'lg' ? 26 : 20)}</span>`;
}

/** First photo as a square thumbnail; the category icon when there is none. */
export function thumb(c, size = 'md') {
  if (!c.photos.length) return catTile(c.category, size);
  return `<span class="thumb thumb-${size}"><img src="${esc(c.photos[0])}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('broken')">${icon(c.category, 18)}</span>`;
}

export function ddayChip(c) {
  if (c.dday === null || c.phase.id === 'done') return '';
  const urgent = c.phase.id === 'review' && c.dday <= 3;
  return `<span class="dday phase-${c.phase.id}${urgent ? ' urgent' : ''}">${dLabel(c.dday)}</span>`;
}

/** Where this campaign stands, in words: my stage when selected, the phase otherwise. */
export function stageChip(c) {
  if (c.stage) {
    const s = STAGES[c.stage];
    const late = visitOverdue(c);
    return `<span class="stage-chip stage-${c.stage}${late ? ' late' : ''}">${icon(late ? 'bell' : s.ic, 13)}${late ? '방문 확인' : s.label}</span>`;
  }
  if (c.phase.id === 'waiting') {
    const sub = c.phase.closed ? '모집 마감' : `모집 ${fmtMD(c.applyEnd)}까지`;
    const head = c.announce ? `발표 ${fmtMD(c.announce)}` : '발표 대기';
    return `<span class="phase-chip phase-waiting">${icon('bell', 13)}${head}</span><span class="phase-sub">${sub}</span>`;
  }
  return `<span class="phase-chip phase-${c.phase.id}">${c.phase.label}</span>`;
}

/** Three-step progress: 신청 → 발표 → 리뷰. */
export function steps(c) {
  const at = { waiting: c.phase.closed ? 1 : 0, missed: 1, review: 2, done: 3 }[c.phase.id];
  const items = [
    ['send', '신청 마감', fmtMD(c.applyEnd)],
    ['bell', '발표', fmtMD(c.announce)],
    ['pen', '리뷰 마감', fmtMD(c.reviewEnd)],
  ];
  return `<ol class="steps">${items
    .map(([ic, label, date], i) => {
      const state = i < at ? 'past' : i === at ? 'now' : 'next';
      return `<li class="step ${state}"><span class="step-k">${icon(ic, 13)}${label}</span><b>${date}</b></li>`;
    })
    .join('')}</ol>`;
}

export function offerList(c, max = 3) {
  const lines = offerLines(c.offer);
  const shown = lines.slice(0, max);
  return `<ul class="offer-list">${shown.map((l, i) => `<li>${i === 0 ? icon('gift', 14) : '<i class="tick"></i>'}<span>${esc(l)}</span></li>`).join('')}${
    lines.length > max ? `<li class="more-line"><i class="tick"></i><span>그 외 ${lines.length - max}가지</span></li>` : ''
  }</ul>`;
}

/** Opens the visit planner in the detail sheet. Shows the plan once there is one. */
export function planButton(c) {
  const { visit, time, reserved, visited } = c.rec;
  if (!visit) return `<button type="button" class="plan-btn" data-plan="${esc(c.key)}">${icon('calendar', 16)}<span>방문 일정 정하기</span></button>`;
  const state = visited ? '다녀옴' : reserved ? '예약 완료' : '예약 전';
  return `<button type="button" class="plan-btn set${visited ? ' done' : reserved ? ' booked' : ''}" data-plan="${esc(c.key)}">
    ${icon(visited ? 'check' : 'calendar', 16)}<span class="plan-when">${fmtMDW(visit)}${time ? ` ${fmtTime(time)}` : ''}</span><span class="plan-state">${state}</span>
  </button>`;
}

export function naverMapUrl(c) {
  return `https://map.naver.com/p/search/${encodeURIComponent(c.address ? `${c.name} ${c.address.split(' ').slice(0, 3).join(' ')}` : c.name)}`;
}

/** Shop's visit rules, first line in bold where people look. */
export function rulesList(c, max = 4) {
  const rules = c.info?.visitRules || [];
  if (!rules.length) return '';
  return `<ul class="rules">${rules.slice(0, max).map((r) => `<li>${icon('clock', 14)}<span>${esc(r)}</span></li>`).join('')}</ul>`;
}

const RISK_IC = { onsite: 'pen', send: 'send', book: 'phone', days: 'calendar', hours: 'clock' };
/** Penalty-risk conditions as badges, shown above the card body. Only for places I go to. */
export function riskBadges(c, max = 4) {
  const flags = riskFlags(c);
  if (!flags.length) return '';
  return `<ul class="risk-row" aria-label="꼭 지킬 조건">${flags.slice(0, max).map((f) => `<li class="risk risk-${f.id}" title="${esc(f.why)}">${icon(RISK_IC[f.id], 13)}${esc(f.label)}</li>`).join('')}</ul>`;
}

export function campaignCard(c, sites) {
  return `
  <article class="card phase-${c.phase.id}-card" data-peek="${esc(c.key)}">
    <div class="card-top">
      ${thumb(c)}
      <div class="card-head">
        <div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region || '')}</span></div>
        <button type="button" class="card-title" data-open="${esc(c.key)}">${esc(c.name)}</button>
      </div>
      ${ddayChip(c)}
    </div>
    ${c.stage && c.stage !== 'posted' ? riskBadges(c) : ''}
    <div class="chip-row">${stageChip(c)}</div>
    ${offerList(c)}
    ${steps(c)}
    <div class="card-actions">
      <button type="button" class="link-btn" data-open="${esc(c.key)}">${icon('list', 15)}자세히</button>
      <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)}사이트</a>
    </div>
  </article>`;
}

/** The contents page (photos, videos, memo) for one selected campaign. */
export const contentsHref = (c) => `#review?key=${encodeURIComponent(c.key)}${c.rec.visit ? `&date=${c.rec.visit}` : ''}`;

export function emptyState(text) {
  return `<div class="empty">${icon('search', 28)}<p>${esc(text)}</p></div>`;
}

/** Section heading in the editorial style: number, rule, English italic word, Korean title. */
export function secHead(no, en, ko, extra = '') {
  return `<div class="sec-head reveal">
    <div class="sec-meta"><span class="sec-no">N°${String(no).padStart(2, '0')}</span><span class="sec-line"></span>${extra}</div>
    <h2 class="sec-title"><em>${esc(en)}</em><span>${esc(ko)}</span></h2>
  </div>`;
}
