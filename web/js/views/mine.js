import { icon } from '../icons.js';
import { esc, fmtMDW, sortByUrgency, matches, STAGES } from '../model.js';
import { thumb, siteBadge, ddayChip, offerList, visitButton } from '../components.js';
import { mountSearch } from '../search.js';
import { exportRecs, importRecs } from '../store.js';

const ORDER = ['plan', 'visit', 'write', 'posted'];
const HINT = {
  plan: '선정됐어요. 방문할 날을 골라 주세요.',
  visit: '방문일이 잡혔어요.',
  write: '다녀왔다면 포스팅 링크를 넣어 주세요.',
  posted: '포스팅까지 끝났어요.',
};

function postField(c) {
  const url = c.rec.postUrl;
  if (url) {
    return `<div class="post-done">
      <a class="link-btn primary" href="${esc(url)}" target="_blank" rel="noopener">${icon('link', 15)}내 포스팅 보기</a>
      <button type="button" class="link-btn ghost" data-post-clear="${esc(c.key)}">${icon('pen', 15)}링크 바꾸기</button>
    </div>`;
  }
  if (c.status !== 'selected') return '';
  return `<form class="post-form" data-post="${esc(c.key)}">
    <label class="post-input">${icon('link', 16)}
      <input type="url" name="url" inputmode="url" placeholder="내 포스팅 주소 붙여넣기" aria-label="${esc(c.name)} 포스팅 주소">
    </label>
    <button class="link-btn primary" type="submit">${icon('check', 15)}리뷰 완료</button>
    <p class="post-error" role="alert" hidden>주소 형식을 확인해 주세요.</p>
  </form>`;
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
    ${offerList(c, 2)}
    <ul class="facts">
      <li>${icon('calendar', 15)}<span>리뷰 기간</span><b>${fmtMDW(c.reviewStart)} ~ ${fmtMDW(c.reviewEnd)}</b></li>
    </ul>
    <div class="mine-actions">${c.stage === 'posted' && !c.rec.visit ? '' : visitButton(c)}${postField(c)}</div>
  </article>`;
}

export function renderMine(root, data) {
  const { sites } = data;
  const state = { q: '' };

  root.innerHTML = `
  <header class="view-head"><h1>${icon('user', 22)}내 체험</h1>
    <div class="head-actions">
      <button type="button" class="link-btn" id="backup">${icon('download', 15)}백업</button>
      <label class="link-btn">${icon('upload', 15)}불러오기<input type="file" id="restore" accept="application/json" hidden></label>
    </div>
  </header>
  <p class="muted small note">${icon('image', 14)}<span>방문일과 포스팅 링크는 이 기기에 저장돼요.<br>기기를 바꿀 땐 백업 파일을 옮겨 주세요.</span></p>
  <p class="muted small note" id="restore-msg" role="status" hidden></p>
  <div class="stage-bar" id="stage-bar"></div>
  <div class="view-search" id="mine-search"></div>
  <div id="groups"></div>`;

  const draw = () => {
    const mine = data.list.filter((c) => c.stage);
    const q = state.q.trim();
    const shown = mine.filter((c) => !q || matches(c, q));
    root.querySelector('#stage-bar').innerHTML = ORDER.map((s) => {
      const n = mine.filter((c) => c.stage === s).length;
      return `<a class="stage-tile stage-${s}" href="#mine-${s}">${icon(STAGES[s].ic, 20)}<b>${n}</b><span>${STAGES[s].label}</span></a>`;
    }).join('');
    root.querySelector('#groups').innerHTML = mine.length
      ? ORDER.map((s) => {
          const items = sortByUrgency(shown.filter((c) => c.stage === s));
          if (!items.length) return '';
          return `<section class="panel" id="mine-${s}">
            <div class="panel-head"><h2>${icon(STAGES[s].ic, 20)}${STAGES[s].label}<span class="count-pill">${items.length}</span></h2></div>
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

  root.querySelector('#backup').addEventListener('click', () => {
    const blob = new Blob([exportRecs()], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `my-experience-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  });
  root.querySelector('#restore').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    let msg;
    try {
      msg = `백업에서 ${importRecs(await f.text())}건을 불러왔어요.`;
    } catch {
      msg = '백업 파일을 읽지 못했어요.';
    }
    // importRecs re-renders the view, so look the message slot up again.
    const out = document.getElementById('restore-msg');
    if (out) { out.textContent = msg; out.hidden = false; }
  });

  draw();
  return draw;
}
