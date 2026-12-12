// Detail sheet (opened by any [data-open]) and the hover photo preview ([data-peek]).
import { icon } from './icons.js';
import { esc, fmtMDW, offerLines } from './model.js';
import { siteBadge, ddayChip, stageChip, visitButton } from './components.js';

const img = (src) => `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`;

function sheetHtml(c, sites) {
  const fact = (ic, k, v) => (v ? `<li>${icon(ic, 16)}<span>${k}</span><b>${v}</b></li>` : '');
  return `
  <div class="sheet-head">
    <div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region || '')}</span></div>
    <button type="button" class="icon-btn" data-close aria-label="닫기">${icon('close', 18)}</button>
  </div>
  <h2 class="sheet-title">${esc(c.name)}</h2>
  <div class="sheet-status">${stageChip(c)}${ddayChip(c)}</div>
  ${c.photos.length ? `<div class="sheet-photos n${Math.min(c.photos.length, 4)}">${c.photos.slice(0, 4).map(img).join('')}</div>` : ''}
  <h3 class="sheet-sub">${icon('gift', 16)}체험권</h3>
  <ul class="offer-list full">${offerLines(c.offer).map((l) => `<li><i class="tick"></i><span>${esc(l)}</span></li>`).join('')}</ul>
  <h3 class="sheet-sub">${icon('calendar', 16)}일정</h3>
  <ul class="facts">
    ${fact('send', '신청 마감', c.applyEnd && fmtMDW(c.applyEnd))}
    ${fact('bell', '발표', c.announce && fmtMDW(c.announce))}
    ${fact('pen', '리뷰 기간', c.reviewStart && `${fmtMDW(c.reviewStart)} ~ ${fmtMDW(c.reviewEnd)}`)}
    ${fact('pin', '내 방문일', c.rec.visit && fmtMDW(c.rec.visit))}
  </ul>
  ${c.address ? `<p class="sheet-addr">${icon('map', 16)}<span>${esc(c.address)}</span></p>` : ''}
  <div class="sheet-actions">
    ${c.stage && c.status === 'selected' ? visitButton(c) : ''}
    ${c.rec.postUrl ? `<a class="link-btn primary" href="${esc(c.rec.postUrl)}" target="_blank" rel="noopener">${icon('link', 15)}내 포스팅</a>` : ''}
    ${c.stage ? `<a class="link-btn" href="#mine" data-close>${icon('user', 15)}내 체험에서 관리</a>` : ''}
    <a class="link-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address || c.name)}" target="_blank" rel="noopener">${icon('map', 15)}지도</a>
    <a class="link-btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 15)}캠페인 사이트</a>
  </div>`;
}

export function setupSheet(getData) {
  const dlg = document.createElement('dialog');
  dlg.className = 'sheet';
  dlg.setAttribute('aria-label', '캠페인 자세히');
  document.body.appendChild(dlg);
  let openKey = null;

  const render = () => {
    const d = getData();
    const c = d && d.list.find((x) => x.key === openKey);
    if (c) dlg.innerHTML = `<div class="sheet-inner">${sheetHtml(c, d.sites)}</div>`;
  };
  const open = (key) => { openKey = key; render(); if (!dlg.open) dlg.showModal(); };

  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close]');
    if (closer && dlg.contains(closer)) { dlg.close(); return; }
    const t = e.target.closest('[data-open]');
    if (t) { e.preventDefault(); open(t.dataset.open); }
  });
  // Click on the backdrop closes.
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { openKey = null; });
  return { refresh: () => { if (openKey) render(); } };
}

export function setupPeek(getData) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const box = document.createElement('div');
  box.className = 'peek';
  box.setAttribute('aria-hidden', 'true');
  box.hidden = true;
  document.body.appendChild(box);
  let current = null;
  let timer = 0;

  const show = (el) => {
    const c = getData()?.list.find((x) => x.key === el.dataset.peek);
    if (!c || !c.photos.length) return;
    box.innerHTML = `<div class="peek-grid n${Math.min(c.photos.length, 4)}">${c.photos.slice(0, 4).map(img).join('')}</div>
      <p class="peek-name">${icon(c.category, 14)}<span>${esc(c.name)}</span></p>`;
    box.hidden = false;
    const r = el.getBoundingClientRect();
    const w = box.offsetWidth, h = box.offsetHeight, gap = 10;
    let x = r.right + gap;
    if (x + w > innerWidth - 8) x = r.left - w - gap;
    if (x < 8) x = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    let y = r.top;
    if (x === r.left || (x > r.left && x < r.right)) y = r.bottom + gap;
    y = Math.min(Math.max(8, y), innerHeight - h - 8);
    // left/top (not transform) so the pop-in animation can own transform.
    box.style.left = `${Math.round(x)}px`;
    box.style.top = `${Math.round(y)}px`;
  };
  const hide = () => { clearTimeout(timer); box.hidden = true; current = null; };

  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[data-peek]');
    if (el === current) return;
    hide();
    if (!el) return;
    current = el;
    timer = setTimeout(() => show(el), 180);
  });
  document.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('pointerdown', hide);
}
