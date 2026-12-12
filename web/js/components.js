import { icon, CATEGORY_LABEL } from './icons.js';
import { esc, fmtMD, fmtMDW, dLabel, offerLines, STAGES } from './model.js';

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

export function stageChip(c) {
  if (!c.stage) return `<span class="phase-label phase-${c.phase.id}">${c.phase.label}</span>`;
  const s = STAGES[c.stage];
  return `<span class="stage-chip stage-${c.stage}">${icon(s.ic, 13)}${s.label}</span>`;
}

/** Three-step progress: 신청 → 발표 → 리뷰. */
export function steps(c) {
  const at = { open: 0, waiting: 1, missed: 1, review: 2, done: 3 }[c.phase.id];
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

export function visitButton(c) {
  const v = c.rec.visit;
  return `<label class="visit-btn${v ? ' set' : ''}">
    ${icon('calendar', 16)}<span>${v ? `${fmtMDW(v)} 방문` : '방문일 정하기'}</span>
    <input type="date" data-visit="${esc(c.key)}" value="${esc(v || '')}" min="${esc(c.reviewStart || '')}" max="${esc(c.reviewEnd || '')}" aria-label="${esc(c.name)} 방문일">
  </label>`;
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
      <div class="card-side">${stageChip(c)}${ddayChip(c)}</div>
    </div>
    ${offerList(c)}
    ${steps(c)}
    <div class="card-actions">
      <button type="button" class="link-btn" data-open="${esc(c.key)}">${icon('list', 15)}자세히</button>
      <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)}사이트</a>
    </div>
  </article>`;
}

export function emptyState(text) {
  return `<div class="empty">${icon('search', 28)}<p>${esc(text)}</p></div>`;
}
