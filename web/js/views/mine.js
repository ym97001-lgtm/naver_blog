import { icon } from '../icons.js';
import { esc, fmtMDW, sortByUrgency, matches, STAGES, visitOverdue } from '../model.js';
import { thumb, siteBadge, ddayChip, offerList, planButton, stageChip, rulesList, secHead, contentsHref, riskBadges } from '../components.js';
import { mountSearch } from '../search.js';
import { checkItems } from '../kit.js';

const ORDER = ['plan', 'visit', 'write', 'posted'];
const EN = { plan: 'Book', visit: 'Visit', write: 'Write', posted: 'Done' };
const HINT = {
  plan: '선정됐어요. 가게 지침을 보고 방문 일정을 잡아 주세요.',
  visit: '방문일이 잡혔어요. 다녀오면 "다녀왔어요"를 눌러 주세요.',
  write: '다녀왔어요. 포스팅을 올리고 링크를 넣어 주세요.',
  posted: '포스팅까지 끝났어요. 사이트 등록도 확인해 주세요.',
};

function nextStep(c) {
  const k = esc(c.key);
  if (visitOverdue(c)) {
    return `<div class="nudge">${icon('bell', 15)}<span>${fmtMDW(c.rec.visit)}에 다녀오셨나요?</span>
      <button type="button" class="link-btn primary" data-mark="visited" data-key="${k}">${icon('check', 14)}다녀왔어요</button></div>`;
  }
  if (c.stage === 'write') {
    const items = checkItems(c);
    const done = items.filter(([id]) => c.rec.checks?.[id]).length;
    return `<div class="tool-row">
      <a class="link-btn primary" href="${contentsHref(c)}">${icon('camera', 14)}사진·메모 올리기</a>
      <button type="button" class="link-btn" data-open="${k}">${icon('check', 14)}체크리스트 ${done}/${items.length}</button>
    </div>
    <form class="post-form" data-post="${k}">
      <label class="post-input">${icon('link', 16)}<input type="url" name="url" inputmode="url" placeholder="내 포스팅 주소 붙여넣기" aria-label="${esc(c.name)} 포스팅 주소"></label>
      <button class="link-btn primary" type="submit">${icon('check', 15)}리뷰 완료</button>
      <p class="post-error" role="alert" hidden>주소 형식을 확인해 주세요.</p>
    </form>`;
  }
  if (c.stage === 'posted' && c.rec.postUrl) {
    return `<div class="post-done">
      <a class="link-btn primary" href="${esc(c.rec.postUrl)}" target="_blank" rel="noopener">${icon('link', 15)}내 포스팅</a>
      ${c.rec.submitted ? `<span class="done-note">${icon('check', 14)}사이트 등록 완료</span>` : `<button type="button" class="link-btn" data-mark="submitted" data-key="${k}">${icon('send', 14)}사이트 등록 완료</button>`}
    </div>`;
  }
  return '';
}

function row(c, sites) {
  return `<article class="mine-card stage-${c.stage}-card" data-peek="${esc(c.key)}">
    <div class="card-top">
      ${thumb(c)}
      <div class="card-head">
        <div class="card-meta">${siteBadge(c.site, sites)}<span class="region">${icon('pin', 12)}${esc(c.region || '')}</span></div>
        <button type="button" class="card-title" data-open="${esc(c.key)}">${esc(c.name)}</button>
      </div>
      ${ddayChip(c)}
    </div>
    ${c.stage === 'posted' ? '' : riskBadges(c)}
    <div class="chip-row">${stageChip(c)}<span class="phase-sub">리뷰 ${fmtMDW(c.reviewStart)} ~ ${fmtMDW(c.reviewEnd)}</span></div>
    ${offerList(c, 2)}
    ${c.stage === 'plan' || c.stage === 'visit' ? rulesList(c, 2) : ''}
    <div class="mine-actions">${c.stage === 'posted' ? '' : planButton(c)}${nextStep(c)}</div>
  </article>`;
}

export function renderMine(root, data) {
  const { sites } = data;
  const state = { q: '' };

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 My table</p><h1 class="page-title"><em>Mine</em><span>내 체험</span></h1>
    <p class="muted small">방문 일정, 다녀온 곳, 포스팅 링크를 저장해요. 휴대폰과 PC에서 같이 보려면 <a class="text-link" href="#my">마이</a>에서 기기 연결이나 네이버 로그인을 해 주세요. 백업은 <a class="text-link" href="#tools">도구</a>에서 할 수 있어요.</p></header>
  <div class="stage-bar" id="stage-bar"></div>
  <div class="view-search" id="mine-search"></div>
  <div id="groups"></div>`;

  const draw = () => {
    const mine = data.list.filter((c) => c.stage);
    const q = state.q.trim();
    const shown = mine.filter((c) => !q || matches(c, q));
    root.querySelector('#stage-bar').innerHTML = ORDER.map((s) => {
      const n = mine.filter((c) => c.stage === s).length;
      return `<a class="stage-tile stage-${s}" href="#mine-${s}">${icon(STAGES[s].ic, 18)}<b>${n}</b><span>${STAGES[s].label}</span></a>`;
    }).join('');
    root.querySelector('#groups').innerHTML = mine.length
      ? ORDER.map((s, i) => {
          const items = sortByUrgency(shown.filter((c) => c.stage === s));
          if (!items.length) return '';
          return `<section class="block" id="mine-${s}">
            ${secHead(i + 1, EN[s], STAGES[s].label, `<span class="count-pill">${items.length}</span>`)}
            <p class="muted small group-hint">${HINT[s]}</p>
            <div class="card-grid">${items.map((c) => row(c, sites)).join('')}</div>
          </section>`;
        }).join('') || `<div class="empty">${icon('search', 28)}<p>찾는 체험이 없어요.</p></div>`
      : `<div class="empty">${icon('pin', 28)}<p>아직 선정된 체험이 없어요.<br>선정되면 여기에 모여요.</p></div>`;
  };

  mountSearch(root.querySelector('#mine-search'), () => data, {
    dropdown: false,
    placeholder: '내 체험에서 가게, 날짜 찾기',
    onInput: (q) => { state.q = q; draw(); },
  });
  draw();
}
