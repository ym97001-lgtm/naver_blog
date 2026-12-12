// Detail sheet (opened by any [data-open], or [data-plan] to jump to the visit planner)
// and the hover photo preview ([data-peek]).
import { icon } from './icons.js';
import { esc, fmtMDW, offerLines } from './model.js';
import { siteBadge, ddayChip, stageChip, rulesList, naverMapUrl, contentsHref } from './components.js';
import { visitWarnings, leadDays } from './visit-rules.js';
import { missionLines, checkItems } from './kit.js';

const img = (src) => `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`;
const toggle = (key, flag, on, label, ic) =>
  `<label class="toggle-pill${on ? ' on' : ''}"><input type="checkbox" data-key="${esc(key)}" data-flag="${flag}"${on ? ' checked' : ''}>${icon(ic, 15)}<span>${label}</span></label>`;

function planner(c) {
  const k = esc(c.key);
  const { visit = '', time = '', reserved, visited, hours = '' } = c.rec;
  const warn = visitWarnings(c);
  const lead = leadDays(c);
  return `<section class="sheet-block" id="plan-block">
    <h3 class="sheet-sub">${icon('calendar', 16)}방문 계획</h3>
    <div class="plan-info">
      <div class="plan-col">
        <p class="plan-k">가게 방문 지침</p>
        ${rulesList(c, 6) || '<p class="muted small">캠페인 페이지에 적힌 방문 지침이 없어요.</p>'}
      </div>
      <div class="plan-col">
        <p class="plan-k">영업시간과 휴무</p>
        ${(c.info?.hours || []).map((h) => `<p class="small">${esc(h)}</p>`).join('')}
        <input class="field" data-key="${k}" data-field="hours" value="${esc(hours)}" maxlength="300" placeholder="예) 11:30~21:00, 월 휴무, 브레이크 15~17시" aria-label="영업시간과 휴무 메모">
        <a class="text-link" href="${esc(c.info?.placeUrl || naverMapUrl(c))}" target="_blank" rel="noopener">${icon('external', 13)}네이버 플레이스에서 영업시간 확인</a>
      </div>
    </div>
    <div class="plan-form">
      <label class="field-wrap">${icon('calendar', 16)}<span class="sr-only">방문 날짜</span>
        <input type="date" data-key="${k}" data-field="visit" value="${esc(visit)}" min="${esc(c.reviewStart || '')}" max="${esc(c.reviewEnd || '')}"></label>
      <label class="field-wrap">${icon('clock', 16)}<span class="sr-only">방문 시간</span>
        <input type="time" data-key="${k}" data-field="time" value="${esc(time)}" step="600"></label>
    </div>
    <div class="toggle-row">
      ${toggle(c.key, 'reserved', reserved, '예약 완료', 'phone')}
      ${toggle(c.key, 'visited', visited, '다녀왔어요', 'check')}
    </div>
    ${warn.length ? `<ul class="warn">${warn.map((w) => `<li>${icon('alert', 15)}<span>${esc(w)}</span></li>`).join('')}</ul>` : visit ? `<p class="ok">${icon('check', 15)}<span>지침과 맞지 않는 점이 보이지 않아요.</span></p>` : lead ? `<p class="muted small">방문 ${lead}일 전까지 예약해야 해요.</p>` : ''}
    <div class="tool-row">
      <button type="button" class="link-btn" data-copy="booking" data-key="${k}">${icon('copy', 15)}예약 문자 복사</button>
      ${visit ? `<button type="button" class="link-btn" data-ics="${k}">${icon('download', 15)}캘린더에 추가</button>` : ''}
      <a class="link-btn" href="${esc(naverMapUrl(c))}" target="_blank" rel="noopener">${icon('map', 15)}네이버 지도</a>
    </div>
  </section>`;
}

function reviewPrep(c) {
  const k = esc(c.key);
  const checks = c.rec.checks || {};
  const kw = [...(c.info?.titleKeywords || []), ...(c.info?.keywords || [])];
  const items = checkItems(c);
  const done = items.filter(([id]) => checks[id]).length;
  return `<section class="sheet-block">
    <h3 class="sheet-sub">${icon('pen', 16)}리뷰 준비<span class="count-pill">${done}/${items.length}</span></h3>
    <a class="link-btn primary rv-cta" href="${contentsHref(c)}" data-close>${icon('camera', 15)}사진·동영상·메모 올리기</a>
    <ul class="checklist">${items.map(([id, label]) => `<li><label class="${checks[id] ? 'on' : ''}"><input type="checkbox" data-key="${k}" data-check="${id}"${checks[id] ? ' checked' : ''}><i></i><span>${label}</span></label></li>`).join('')}</ul>
    ${kw.length ? `<p class="plan-k">필수 키워드</p><div class="kw-row">${kw.map((w) => `<span class="kw">${esc(w)}</span>`).join('')}</div>` : ''}
    <div class="tool-row">
      ${kw.length ? `<button type="button" class="link-btn" data-copy="keywords" data-key="${k}">${icon('copy', 15)}키워드</button>` : ''}
      <button type="button" class="link-btn" data-copy="hashtags" data-key="${k}">${icon('tag', 15)}해시태그</button>
      <button type="button" class="link-btn" data-copy="disclosure" data-key="${k}">${icon('copy', 15)}공정위 문구</button>
      <button type="button" class="link-btn" data-copy="info" data-key="${k}">${icon('note', 15)}글 준비 메모</button>
    </div>
    <p class="muted small">글 준비 메모는 /post가 읽는 info.md 양식이에요. 폴더 이름도 함께 복사돼요.</p>
    ${postBox(c)}
  </section>`;
}

function postBox(c) {
  const k = esc(c.key);
  if (c.rec.postUrl) {
    return `<div class="post-done">
      <a class="link-btn primary" href="${esc(c.rec.postUrl)}" target="_blank" rel="noopener">${icon('link', 15)}내 포스팅</a>
      <button type="button" class="link-btn ghost" data-post-clear="${k}">${icon('pen', 15)}링크 바꾸기</button>
    </div>
    <div class="toggle-row">${toggle(c.key, 'submitted', c.rec.submitted, '사이트에 리뷰 등록 완료', 'send')}</div>`;
  }
  return `<form class="post-form" data-post="${k}">
    <label class="post-input">${icon('link', 16)}<input type="url" name="url" inputmode="url" placeholder="내 포스팅 주소 붙여넣기" aria-label="${esc(c.name)} 포스팅 주소"></label>
    <button class="link-btn primary" type="submit">${icon('check', 15)}리뷰 완료</button>
    <p class="post-error" role="alert" hidden>주소 형식을 확인해 주세요.</p>
  </form>`;
}

function sheetHtml(c, sites) {
  const fact = (ic, k, v) => (v ? `<li>${icon(ic, 16)}<span>${k}</span><b>${v}</b></li>` : '');
  const selected = c.status === 'selected';
  const mission = missionLines(c);
  return `
  <div class="sheet-head">
    <div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region || '')}</span></div>
    <button type="button" class="icon-btn" data-close aria-label="닫기">${icon('close', 18)}</button>
  </div>
  <h2 class="sheet-title">${esc(c.name)}</h2>
  <div class="chip-row">${stageChip(c)}${ddayChip(c)}</div>
  ${c.photos.length ? `<div class="sheet-photos n${Math.min(c.photos.length, 4)}">${c.photos.slice(0, 4).map(img).join('')}</div>` : ''}
  ${selected ? planner(c) + reviewPrep(c) : ''}
  <h3 class="sheet-sub">${icon('gift', 16)}체험권</h3>
  <ul class="offer-list full">${offerLines(c.offer).map((l) => `<li><i class="tick"></i><span>${esc(l)}</span></li>`).join('')}</ul>
  ${!selected && (c.info?.visitRules || []).length ? `<h3 class="sheet-sub">${icon('clock', 16)}방문 지침</h3>${rulesList(c, 6)}` : ''}
  ${!selected && mission.length ? `<h3 class="sheet-sub">${icon('pen', 16)}리뷰 미션</h3><div class="kw-row">${mission.map((l) => `<span class="kw">${esc(l)}</span>`).join('')}</div>` : ''}
  <h3 class="sheet-sub">${icon('calendar', 16)}일정</h3>
  <ul class="facts">
    ${fact('send', '신청 마감', c.applyEnd && fmtMDW(c.applyEnd))}
    ${fact('bell', '발표', c.announce && fmtMDW(c.announce))}
    ${fact('pen', '리뷰 기간', c.reviewStart && `${fmtMDW(c.reviewStart)} ~ ${fmtMDW(c.reviewEnd)}`)}
  </ul>
  ${c.address ? `<p class="sheet-addr">${icon('map', 16)}<span>${esc(c.address)}</span></p>` : ''}
  ${selected ? `<h3 class="sheet-sub">${icon('note', 16)}메모</h3><textarea class="field note" data-key="${esc(c.key)}" data-field="note" rows="3" maxlength="1000" placeholder="동행, 주차, 먹을 메뉴 같은 메모">${esc(c.rec.note || '')}</textarea>` : ''}
  <div class="sheet-actions">
    <a class="link-btn" href="${esc(naverMapUrl(c))}" target="_blank" rel="noopener">${icon('map', 15)}네이버 지도</a>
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
    if (!c) return;
    const y = dlg.scrollTop; // a saved field re-renders the sheet; keep the place
    dlg.innerHTML = `<div class="sheet-inner">${sheetHtml(c, d.sites)}</div>`;
    dlg.scrollTop = y;
  };
  const open = (key, toPlan) => {
    openKey = key;
    render();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    if (toPlan) requestAnimationFrame(() => dlg.querySelector('#plan-block')?.scrollIntoView({ block: 'start' }));
  };

  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close]');
    if (closer && dlg.contains(closer)) { dlg.close(); return; }
    const t = e.target.closest('[data-open], [data-plan]');
    if (t) { e.preventDefault(); open(t.dataset.open || t.dataset.plan, Boolean(t.dataset.plan)); }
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
