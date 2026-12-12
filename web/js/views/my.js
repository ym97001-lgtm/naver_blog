// 마이페이지: my account, the campaign sites this dashboard is connected to, every other
// platform I could connect next, and the shortcuts to tools and backup.
import { icon } from '../icons.js';
import { esc, fmtMD } from '../model.js';
import { secHead } from '../components.js';
import { getSettings, saveSettings } from '../store.js';
import { PLATFORMS, PLATFORM_SOURCE } from '../platforms.js';
import { copyText } from '../kit.js';
import { whoAmI, signOut } from '../cloud.js';

const BLOG = { name: '공뚜니의 먹짱일기', url: 'https://blog.naver.com/eenoeyh', id: 'eenoeyh' };

export function renderMy(root, data) {
  const s = getSettings();
  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Account</p><h1 class="page-title"><em>My page</em><span>마이페이지</span></h1></header>

  <section class="block">${secHead(1, 'Account', '계정')}
    <div class="panel reveal my-account">
      <div class="my-row">${icon('user', 18)}<span class="my-k">블로거 이름</span><b>${esc(s.name)}</b><a class="link-btn ghost" href="#tools">${icon('pen', 14)}바꾸기</a></div>
      <div class="my-row">${icon('home', 18)}<span class="my-k">블로그</span><a class="my-v" href="${BLOG.url}" target="_blank" rel="noopener">${BLOG.name}<small>blog.naver.com/${BLOG.id}</small></a></div>
      <div class="my-row" id="my-login">${icon('lock', 18)}<span class="my-k">네이버 로그인</span><span class="chip muted my-chip">확인 중</span></div>
      <p class="muted small">로그인하면 휴대폰 어디서든 사진을 올리고, 방문일과 메모 같은 기록이 휴대폰과 PC에서 똑같이 보여요.</p>
    </div>
  </section>

  <section class="block">${secHead(2, 'Connected', '연동된 체험단', `<span class="count-pill">${data.sites.length}곳</span>`)}
    <div class="my-sites">${data.sites.map((site) => siteCard(site, data)).join('')}</div>
    <p class="muted small reveal">PC의 예약 작업 <code>체험단 신청</code>이 매일 로그인된 Chrome에서 내 캠페인을 읽어 이곳을 갱신해요. 마지막 갱신 ${esc(fmtMD(data.updatedAt))}.</p>
  </section>

  <section class="block">${secHead(3, 'Platforms', '체험단 사이트', `<span class="count-pill">${PLATFORMS.length}곳</span>`)}
    <p class="muted small reveal">목록 출처: <a class="u" href="${PLATFORM_SOURCE.url}" target="_blank" rel="noopener">${PLATFORM_SOURCE.name}</a> (${PLATFORM_SOURCE.date} 기준). <b>연동하기</b>로 고른 사이트는 이 기기에 요청 목록으로 남아요. <b>요청 목록 복사</b>를 눌러 PC의 Claude에게 붙여넣으면 그 사이트 수집기를 만들어 붙여요.</p>
    <div class="filters">
      <div class="seg" id="pf-seg" role="tablist"></div>
      <label class="field-wrap">${icon('search', 16)}<input id="pf-q" placeholder="사이트 이름 찾기" aria-label="사이트 이름 찾기"></label>
      <button type="button" class="link-btn" id="pf-copy">${icon('copy', 15)}요청 목록 복사</button>
    </div>
    <ul class="pf-list" id="pf-list"></ul>
  </section>

  <section class="block">${secHead(4, 'Tools', '도구와 백업')}
    <div class="my-tools reveal">
      <a class="panel my-tool" href="#tools">${icon('pen', 20)}<b>원고 점검</b><small>글자 수, 키워드, 공정위 문구</small></a>
      <a class="panel my-tool" href="#tools">${icon('phone', 20)}<b>예약 문자 설정</b><small>이름, 인원</small></a>
      <a class="panel my-tool" href="#tools">${icon('download', 20)}<b>일정 내보내기, 백업</b><small>휴대폰 캘린더, 기록 파일</small></a>
    </div>
  </section>`;

  drawLogin(root.querySelector('#my-login'));
  const state = { f: 'all', q: '' };
  const want = () => new Set(getSettings().want);
  const statusOf = (p) => (p.id ? 'on' : want().has(p.name) ? 'want' : 'off');
  const draw = () => {
    const w = want();
    const n = { all: PLATFORMS.length, on: PLATFORMS.filter((p) => p.id).length, want: PLATFORMS.filter((p) => !p.id && w.has(p.name)).length };
    n.off = n.all - n.on - n.want;
    root.querySelector('#pf-seg').innerHTML = [['all', '전체'], ['on', '연동됨'], ['want', '연동 요청'], ['off', '미연동']]
      .map(([v, l]) => `<button type="button" role="tab" class="seg-btn" data-v="${v}" aria-selected="${state.f === v}"><span>${l}</span><b>${n[v]}</b></button>`).join('');
    const rows = PLATFORMS.filter((p) => (state.f === 'all' || statusOf(p) === state.f) && p.name.includes(state.q.trim()));
    root.querySelector('#pf-list').innerHTML = rows.map((p) => {
      const st = statusOf(p);
      const badge = { on: `<span class="chip good">${icon('check', 12)}연동됨</span>`, want: `<span class="chip warm">${icon('clock', 12)}요청함</span>`, off: '' }[st];
      const act = st === 'on'
        ? `<a class="link-btn ghost" href="#list?site=${p.id}">${icon('list', 14)}목록</a>`
        : `<button type="button" class="link-btn${st === 'want' ? ' ghost' : ''}" data-want="${esc(p.name)}">${st === 'want' ? '요청 취소' : `${icon('link', 14)}연동하기`}</button>`;
      return `<li class="pf-row"><a class="pf-name" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>${badge}${act}</li>`;
    }).join('') || '<li class="muted small">찾는 사이트가 없어요.</li>';
  };
  const sec = root.querySelector('#pf-list').closest('section');
  sec.addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) { state.f = b.dataset.v; draw(); return; }
    const w = e.target.closest('[data-want]');
    if (!w) return;
    const set = want();
    if (set.has(w.dataset.want)) set.delete(w.dataset.want); else set.add(w.dataset.want);
    saveSettings({ want: [...set] });
    draw();
  });
  root.querySelector('#pf-copy').addEventListener('click', async (e) => {
    const list = getSettings().want;
    const btn = e.currentTarget;
    if (!list.length) { btn.lastChild.textContent = '먼저 연동하기를 눌러 주세요'; return; }
    const ok = await copyText(`체험단 사이트 연동 요청: ${list.join(', ')}\n각 사이트의 나의 캠페인 수집기를 만들어 현황판에 붙여 줘 (docs/systems/07-account-cloud-sync.md).`);
    btn.lastChild.textContent = ok ? `${list.length}곳 복사했어요` : '복사하지 못했어요';
  });
  root.querySelector('#pf-q').addEventListener('input', (e) => { state.q = e.target.value; draw(); });
  draw();
}

function siteCard(site, data) {
  const mine = data.list.filter((c) => c.site === site.id);
  const count = (f) => mine.filter(f).length;
  return `<article class="panel my-site reveal">
    <div class="my-site-head"><b>${esc(site.name)}</b><span class="chip good">${icon('check', 12)}연동됨</span></div>
    <dl class="my-stats">
      <div><dt>신청</dt><dd>${count((c) => c.phase.id === 'waiting')}</dd></div>
      <div><dt>선정</dt><dd>${count((c) => c.stage && c.stage !== 'posted')}</dd></div>
      <div><dt>리뷰 완료</dt><dd>${count((c) => c.phase.id === 'done')}</dd></div>
    </dl>
    <div class="tool-row">
      <a class="link-btn" href="${esc(site.myPage)}" target="_blank" rel="noopener">${icon('external', 14)}내 캠페인</a>
      <a class="link-btn ghost" href="#list?site=${esc(site.id)}">${icon('list', 14)}목록에서 보기</a>
    </div>
  </article>`;
}

async function drawLogin(row) {
  const me = await whoAmI();
  if (!row.isConnected) return;
  const lead = `${icon('lock', 18)}<span class="my-k">네이버 로그인</span>`;
  if (me?.user) {
    row.innerHTML = `${lead}<span class="chip good my-chip">${icon('check', 12)}${esc(me.user.nick || '로그인됨')}</span>
      <button type="button" class="link-btn ghost" id="my-out">로그아웃</button>`;
    row.querySelector('#my-out').addEventListener('click', async () => { await signOut(); location.reload(); });
  } else if (me?.configured) {
    row.innerHTML = `${lead}<span class="chip muted my-chip">로그인 전</span><a class="link-btn primary" href="api/auth/naver">${icon('user', 14)}네이버로 로그인</a>`;
  } else {
    row.innerHTML = `${lead}<span class="chip warm my-chip">설정 대기</span><span class="muted small">네이버 개발자센터 앱 등록 후 켜져요</span>`;
  }
}
