// 마이페이지: my account, the campaign sites this dashboard is connected to, every other
// platform I could connect next, and the shortcuts to tools and backup.
import { icon } from '../icons.js';
import { esc, fmtMD } from '../model.js';
import { secHead } from '../components.js';
import { getSettings, saveSettings } from '../store.js';
import { PLATFORMS, PLATFORM_SOURCE } from '../platforms.js';
import { copyText } from '../kit.js';
import { whoAmI, signOut, linkState, linkCreate, linkJoin, linkRotate, linkLeave, savedLinkCode } from '../cloud.js';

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
    <div class="panel reveal my-link" id="my-link" aria-live="polite">
      <div class="my-row">${icon('sync', 18)}<span class="my-k">기기 연결</span><span class="chip muted my-chip">확인 중</span></div>
    </div>
  </section>

  <section class="block">${secHead(2, 'Dashboard', '활동 한눈에')}
    ${dashboard(data)}
  </section>

  <section class="block">${secHead(3, 'Connected', '연동된 체험단', `<span class="count-pill">${data.sites.length}곳</span>`)}
    <div class="my-sites">${data.sites.map((site) => siteCard(site, data)).join('')}</div>
    <p class="muted small reveal">PC의 예약 작업 <code>체험단 신청</code>이 매일 로그인된 Chrome에서 내 캠페인을 읽어 이곳을 갱신해요. 마지막 갱신 ${esc(fmtMD(data.updatedAt))}.</p>
  </section>

  <section class="block">${secHead(4, 'Platforms', '체험단 사이트', `<span class="count-pill">${PLATFORMS.length}곳</span>`)}
    <p class="muted small reveal">목록 출처: <a class="u" href="${PLATFORM_SOURCE.url}" target="_blank" rel="noopener">${PLATFORM_SOURCE.name}</a> (${PLATFORM_SOURCE.date} 기준). <b>연동하기</b>로 고른 사이트는 이 기기에 요청 목록으로 남아요. <b>요청 목록 복사</b>를 눌러 PC의 Claude에게 붙여넣으면 그 사이트 수집기를 만들어 붙여요.</p>
    <div class="filters">
      <div class="seg" id="pf-seg" role="tablist"></div>
      <label class="field-wrap">${icon('search', 16)}<input id="pf-q" placeholder="사이트 이름 찾기" aria-label="사이트 이름 찾기"></label>
      <button type="button" class="link-btn" id="pf-copy">${icon('copy', 15)}요청 목록 복사</button>
    </div>
    <ul class="pf-list" id="pf-list"></ul>
  </section>

  <section class="block">${secHead(5, 'Tools', '도구와 백업')}
    <div class="my-tools reveal">
      <a class="panel my-tool" href="#tools">${icon('pen', 20)}<b>원고 점검</b><small>글자 수, 키워드, 공정위 문구</small></a>
      <a class="panel my-tool" href="#tools">${icon('download', 20)}<b>일정 내보내기, 백업</b><small>휴대폰 캘린더, 기록 파일</small></a>
    </div>
  </section>`;

  drawLogin(root.querySelector('#my-login'));
  drawLink(root.querySelector('#my-link'));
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
  if (me?.user?.via === 'naver' || (me?.user && !me.user.via)) {
    row.innerHTML = `${lead}<span class="chip good my-chip">${icon('check', 12)}${esc(me.user.nick || '로그인됨')}</span>
      <button type="button" class="link-btn ghost" id="my-out">로그아웃</button>`;
    row.querySelector('#my-out').addEventListener('click', async () => { await signOut(); location.reload(); });
  } else if (me?.configured) {
    row.innerHTML = `${lead}<span class="chip muted my-chip">로그인 전</span><a class="link-btn primary" href="api/auth/naver">${icon('user', 14)}네이버로 로그인</a>`;
  } else {
    row.innerHTML = `${lead}<span class="chip warm my-chip">설정 대기</span><span class="muted small">네이버 개발자센터 앱 등록 후 켜져요</span>`;
  }
}

// ---------- 기기 연결: sync my records between phone and PC without Naver login ----------
const LINK_LEAD = `<div class="my-row">${icon('sync', 18)}<span class="my-k">기기 연결</span>`;
const linkUrl = (code) => `${location.origin}${location.pathname}#my?link=${encodeURIComponent(code)}`;

async function drawLink(box) {
  const [st, me] = await Promise.all([linkState(), whoAmI()]);
  if (!box.isConnected) return;
  const code = savedLinkCode();
  const hashCode = (location.hash.match(/[?&]link=([A-Za-z0-9-]+)/) || [])[1] || '';
  if (!st) {
    box.innerHTML = `${LINK_LEAD}<span class="chip muted my-chip">쓸 수 없음</span></div>
      <p class="muted small">이 주소에서는 서버에 닿지 않아요. 현황판 사이트 주소로 열어 주세요.</p>`;
    return;
  }
  if (me?.user?.via === 'naver') {
    box.innerHTML = `${LINK_LEAD}<span class="chip good my-chip">${icon('check', 12)}네이버 로그인으로 동기화 중</span></div>
      <p class="muted small">네이버로 로그인한 기기는 따로 연결하지 않아도 기록이 같이 보여요.</p>`;
    return;
  }
  if (st.linked) {
    box.innerHTML = `${LINK_LEAD}<span class="chip good my-chip">${icon('check', 12)}이 기기 연결됨</span></div>
      <p class="muted small">방문 일정, 메모, 포스팅 링크, 금액이 연결된 기기끼리 같이 보여요. 사진 올리기도 이 기기에서 돼요.</p>
      ${code ? `<p class="plan-k">다른 기기에 넣을 코드</p>
      <p class="link-code"><code>${esc(code)}</code></p>
      <div class="tool-row">
        <button type="button" class="link-btn" data-link-copy="code">${icon('copy', 14)}코드 복사</button>
        <button type="button" class="link-btn" data-link-copy="url">${icon('link', 14)}연결 주소 복사</button>
      </div>
      <p class="muted small">연결 주소를 휴대폰 카카오톡 나에게 보내기 등으로 옮겨 열면 바로 연결돼요. 이 코드는 다른 사람에게 보내지 마세요.</p>` : ''}
      <div class="tool-row">
        <button type="button" class="link-btn ghost" data-link="rotate">${icon('lock', 14)}코드 새로 만들기</button>
        <button type="button" class="link-btn ghost" data-link="leave">이 기기 연결 끊기</button>
      </div>`;
  } else {
    box.innerHTML = `${LINK_LEAD}<span class="chip muted my-chip">연결 전</span></div>
      <p class="muted small">네이버 로그인 전에도 휴대폰과 PC의 기록을 맞출 수 있어요. ${st.exists ? '다른 기기에서 받은 코드를 넣어 주세요.' : '먼저 쓰는 기기 하나에서 연결을 만들고, 나온 코드를 다른 기기에 넣으면 돼요.'}</p>
      ${st.exists ? '' : `<div class="tool-row"><button type="button" class="link-btn primary" data-link="create">${icon('sync', 14)}이 기기에서 연결 만들기</button></div>`}
      <form class="link-join" data-link-form>
        <label class="field-wrap">${icon('lock', 16)}<span class="sr-only">연결 코드</span>
          <input name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" value="${esc(hashCode)}"></label>
        <button type="submit" class="link-btn${st.exists ? ' primary' : ''}">연결하기</button>
      </form>
      <p class="link-err" role="alert" hidden></p>`;
  }
  const err = (m) => { const p = box.querySelector('.link-err'); if (p) { p.textContent = m; p.hidden = false; } };
  box.onclick = async (e) => {
    const cp = e.target.closest('[data-link-copy]');
    if (cp) { cp.lastChild.textContent = (await copyText(cp.dataset.linkCopy === 'url' ? linkUrl(code) : code)) ? '복사했어요' : '복사하지 못했어요'; return; }
    const b = e.target.closest('[data-link]');
    if (!b) return;
    const act = b.dataset.link;
    if (act === 'rotate' && !confirm('새 코드를 만들면 지금 연결된 다른 기기는 모두 끊겨요. 새 코드로 다시 연결해야 해요. 만들까요?')) return;
    if (act === 'leave' && !confirm('이 기기의 연결을 끊을까요? 기록은 이 기기에 그대로 남아요.')) return;
    b.disabled = true;
    try {
      if (act === 'create') await linkCreate();
      if (act === 'rotate') await linkRotate();
      if (act === 'leave') await linkLeave();
    } catch (x) {
      b.disabled = false;
      err(x.code === 409 ? '이미 다른 기기에서 연결을 만들었어요. 그 기기의 코드를 넣어 주세요.' : '연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
      return;
    }
    drawLink(box);
  };
  box.onsubmit = async (e) => {
    if (!e.target.closest('[data-link-form]')) return;
    e.preventDefault();
    const v = e.target.elements.code.value.trim();
    if (!v) { err('코드를 넣어 주세요.'); return; }
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      await linkJoin(v);
      if (/[?&]link=/.test(location.hash)) history.replaceState(null, '', '#my');
    } catch (x) {
      btn.disabled = false;
      err(x.code === 403 ? '코드가 맞지 않아요. 다시 확인해 주세요.' : x.code === 404 ? '아직 만든 연결이 없어요. 먼저 쓰는 기기에서 연결을 만들어 주세요.' : '연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
      return;
    }
    drawLink(box);
  };
}
// ---------- dashboard ----------
const isSelected = (c) => Boolean(c.stage);
const decided = (c) => c.phase.id !== 'waiting';
const rate = (sel, dec) => (dec ? `${Math.round((sel / dec) * 100)}%` : '-');

function counts(list) {
  const sel = list.filter(isSelected);
  return {
    all: list.length,
    waiting: list.filter((c) => !decided(c)).length,
    selected: sel.length,
    posted: sel.filter((c) => c.stage === 'posted').length,
    rate: rate(sel.length, list.filter(decided).length),
  };
}

function dashboard(data) {
  const t = counts(data.list);
  const b = data.blog || {};
  const tile = (k, v, sub = '') => `<div class="dash-tile"><span class="dash-k">${k}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const sites = data.sites.map((site) => ({ site, n: counts(data.list.filter((c) => c.site === site.id)) }));
  const max = Math.max(1, ...sites.map((x) => x.n.all));
  return `<div class="dash reveal">
    <div class="dash-tiles">
      ${tile('전체 캠페인', `${t.all}<i>건</i>`, `발표 대기 ${t.waiting}건`)}
      ${tile('선정', `${t.selected}<i>건</i>`, `선정률 ${t.rate}`)}
      ${tile('리뷰 완료', `${t.posted}<i>건</i>`, `남은 리뷰 ${t.selected - t.posted}건`)}
    </div>
    <div class="panel dash-sites">
      <p class="plan-k">체험단 사이트별</p>
      <table class="dash-table">
        <thead><tr><th scope="col">사이트</th><th scope="col">신청</th><th scope="col">선정</th><th scope="col">리뷰 완료</th><th scope="col">선정률</th></tr></thead>
        <tbody>${sites.map(({ site, n }) => `<tr>
          <th scope="row"><span class="site-badge site-${esc(site.id)}">${esc(site.name)}</span><span class="dash-bar" style="--w:${(n.all / max) * 100}%"><i style="--s:${n.all ? (n.selected / n.all) * 100 : 0}%"></i></span></th>
          <td>${n.all}</td><td><b>${n.selected}</b></td><td>${n.posted}</td><td>${n.rate}</td></tr>`).join('')}</tbody>
      </table>
      <p class="muted small">막대: 신청 수, 진한 부분은 그중 선정. 선정률은 발표가 난 캠페인 기준.</p>
    </div>
    <div class="panel dash-blog">
      <p class="plan-k">${icon('home', 14)}내 블로그</p>
      <div class="dash-tiles">
        ${tile('포스팅', b.posts != null ? `${b.posts}<i>개</i>` : '-', b.lastPost ? `마지막 글 ${fmtMD(b.lastPost)}` : '')}
        ${tile('이웃', b.neighbors != null ? `${b.neighbors.toLocaleString()}<i>명</i>` : '-', b.neighbors == null ? '다음 블로그 수집 때 채워요' : '')}
        ${tile('글당 공감', b.sympathyAvg != null ? b.sympathyAvg : '-', b.commentsAvg != null ? `댓글 평균 ${b.commentsAvg}` : '')}
      </div>
      <p class="muted small">${b.checkedAt ? `블로그 수치는 ${esc(fmtMD(b.checkedAt))}에 읽은 값이에요.` : ''}</p>
    </div>
  </div>`;
}
