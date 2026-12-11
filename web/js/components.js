import { icon, CATEGORY_LABEL } from './icons.js';
import { esc, fmtMD, dLabel } from './model.js';

export function siteBadge(siteId, sites) {
  const s = sites.find((x) => x.id === siteId);
  return `<span class="site-badge site-${esc(siteId)}">${esc(s ? s.name : siteId)}</span>`;
}

export function catTile(cat, size = 'md') {
  return `<span class="cat-tile cat-${cat} cat-${size}" title="${CATEGORY_LABEL[cat] || ''}">${icon(cat, size === 'lg' ? 26 : 20)}</span>`;
}

export function ddayChip(c) {
  if (c.dday === null) return '';
  const urgent = c.phase.id === 'review' && c.dday <= 3;
  return `<span class="dday phase-${c.phase.id}${urgent ? ' urgent' : ''}">${dLabel(c.dday)}</span>`;
}

/** Three-step progress: 신청 → 발표 → 리뷰. */
export function steps(c) {
  const at = { open: 0, waiting: 1, missed: 1, review: 2, done: 3 }[c.phase.id];
  const items = [
    ['send', '신청', `~${fmtMD(c.applyEnd)}`],
    ['bell', '발표', fmtMD(c.announce)],
    ['pen', '리뷰', c.reviewStart ? `${fmtMD(c.reviewStart)}~${fmtMD(c.reviewEnd)}` : '-'],
  ];
  return `<ol class="steps">${items
    .map(([ic, label, date], i) => {
      const state = i < at ? 'past' : i === at ? 'now' : 'next';
      return `<li class="step ${state}">${icon(ic, 14)}<b>${label}</b><span>${date}</span></li>`;
    })
    .join('')}</ol>`;
}

export function campaignCard(c, sites) {
  return `
  <article class="card phase-${c.phase.id}-card">
    <div class="card-top">
      ${catTile(c.category)}
      <div class="card-head">
        <div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region || '')}</span></div>
        <h3 class="card-title">${esc(c.name)}</h3>
      </div>
      <div class="card-side"><span class="phase-label phase-${c.phase.id}">${c.phase.label}</span>${ddayChip(c)}</div>
    </div>
    <p class="offer">${icon('gift', 15)}<span>${esc(c.offer)}</span></p>
    ${steps(c)}
    <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)} 사이트에서 보기</a>
  </article>`;
}

export function emptyState(text) {
  return `<div class="empty">${icon('search', 28)}<p>${esc(text)}</p></div>`;
}
