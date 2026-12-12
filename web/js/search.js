// Search box with a dropdown of matching campaigns. Picking one opens its detail
// sheet (app.js handles [data-open]). Searches name, offer, region, site, status
// and every date (12.19, 12/19, 12월 19일 all work).
import { icon } from './icons.js';
import { esc, fmtMD, matches, sortByUrgency, STAGES } from './model.js';
import { thumb, siteBadge } from './components.js';

const MAX = 8;

function keyDate(c) {
  if (c.rec.visit && c.stage === 'visit') return `${icon('pin', 13)}방문 ${fmtMD(c.rec.visit)}`;
  if (c.phase.id === 'review') return `${icon('clock', 13)}리뷰 마감 ${fmtMD(c.reviewEnd)}`;
  if (c.phase.id === 'done') return `${icon('check', 13)}리뷰 완료`;
  return `${icon('bell', 13)}발표 ${fmtMD(c.announce)}`;
}

function resultRow(c, sites, i) {
  const status = c.stage ? STAGES[c.stage].label : c.phase.label;
  return `<li role="option" id="opt-${i}" class="sr-row" data-open="${esc(c.key)}" data-peek="${esc(c.key)}">
    ${thumb(c, 'sm')}
    <span class="sr-main">
      <b>${esc(c.name)}</b>
      <span class="sr-sub">${siteBadge(c.site, sites)}<span class="sr-status phase-${c.phase.id}">${esc(status)}</span></span>
    </span>
    <span class="sr-date">${keyDate(c)}</span>
  </li>`;
}

/**
 * @param {HTMLElement} host  element to render into
 * @param {() => {list: object[], sites: object[]}} getData
 * @param {{placeholder?: string, size?: 'lg'|'md', onInput?: (q: string) => void, value?: string, dropdown?: boolean}} opts
 */
export function mountSearch(host, getData, opts = {}) {
  const id = `s${Math.random().toString(36).slice(2, 8)}`;
  host.innerHTML = `
  <div class="gsearch gsearch-${opts.size || 'md'}" role="combobox" aria-expanded="false" aria-owns="${id}-list" aria-haspopup="listbox">
    <label class="gsearch-box">${icon('search', 20)}
      <input type="search" autocomplete="off" enterkeyhint="search" value="${esc(opts.value || '')}"
        placeholder="${esc(opts.placeholder || '가게나 날짜로 찾기')}" aria-label="캠페인 검색" aria-controls="${id}-list">
    </label>
    <ul class="gsearch-list" id="${id}-list" role="listbox" hidden></ul>
  </div>`;
  const box = host.querySelector('.gsearch');
  const input = box.querySelector('input');
  const listEl = box.querySelector('.gsearch-list');
  let active = -1;

  const close = () => { listEl.hidden = true; box.setAttribute('aria-expanded', 'false'); active = -1; };
  const setActive = (n) => {
    const rows = [...listEl.querySelectorAll('.sr-row')];
    if (!rows.length) return;
    active = (n + rows.length) % rows.length;
    rows.forEach((r, i) => r.classList.toggle('active', i === active));
    input.setAttribute('aria-activedescendant', rows[active].id);
    rows[active].scrollIntoView({ block: 'nearest' });
  };

  const draw = () => {
    const q = input.value.trim();
    opts.onInput?.(q);
    if (opts.dropdown === false || !q) return close();
    const { list, sites } = getData();
    const hits = sortByUrgency(list.filter((c) => matches(c, q)));
    listEl.innerHTML = hits.length
      ? hits.slice(0, MAX).map((c, i) => resultRow(c, sites, i)).join('') +
        (hits.length > MAX ? `<li class="sr-more"><a href="#list?q=${encodeURIComponent(q)}">${icon('list', 15)}목록에서 ${hits.length}건 전부 보기</a></li>` : '')
      : `<li class="sr-empty">${icon('search', 16)}찾는 캠페인이 없어요</li>`;
    listEl.hidden = false;
    box.setAttribute('aria-expanded', 'true');
    active = -1;
  };

  input.addEventListener('input', draw);
  input.addEventListener('focus', () => { if (input.value.trim()) draw(); });
  input.addEventListener('keydown', (e) => {
    if (listEl.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Escape') close();
    else if (e.key === 'Enter') {
      const row = listEl.querySelectorAll('.sr-row')[active < 0 ? 0 : active];
      if (row) { e.preventDefault(); row.click(); close(); }
    }
  });
  listEl.addEventListener('click', () => setTimeout(close, 0));
  // Close when focus leaves; the delay lets a click on a result land first.
  box.addEventListener('focusout', () => setTimeout(() => { if (!box.contains(document.activeElement)) close(); }, 150));
  return { input, refresh: draw };
}
