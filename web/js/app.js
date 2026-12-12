import { icon } from './icons.js';
import { enrich, esc, fmtMD } from './model.js';
import { setRec, getRec, toggleCheck, onRecChange, cleanUrl } from './store.js';
import { setRefreshNote } from './refresh-note.js';
import { setupSheet, setupPeek } from './sheet.js';
import { setupMotion, playLoader, playEntrance } from './motion.js';
import { bookingMessage, disclosure, hashtags, infoMd, inboxFolder, ics, download, copyText } from './kit.js';
import { renderHome } from './views/home.js';
import { renderList } from './views/list.js';
import { renderCalendar } from './views/calendar.js';
import { renderMine } from './views/mine.js';
import { renderTools } from './views/tools.js';
import { renderReview } from './views/review.js';
import { renderSavings } from './views/savings.js';
import { renderMy } from './views/my.js';
import { renderRoute } from './views/route.js';
import { startRecordSync } from './cloud.js';

// Five tabs. 내 체험 and 마이 each hold related screens, switched by a row of links on top.
const VIEWS = {
  home: { label: '홈', ic: 'home', render: renderHome },
  list: { label: '목록', ic: 'list', render: renderList },
  calendar: { label: '달력', ic: 'calendar', render: renderCalendar },
  mine: { label: '내 체험', ic: 'pen', render: renderMine },
  my: { label: '마이', ic: 'user', render: renderMy },
  review: { label: '콘텐츠', ic: 'camera', render: renderReview, tab: 'mine' },
  route: { label: '동선', ic: 'map', render: renderRoute, tab: 'mine' },
  savings: { label: '절약', ic: 'wallet', render: renderSavings, tab: 'my' },
  tools: { label: '도구', ic: 'tool', render: renderTools, tab: 'my' },
};
const tabOf = (id) => VIEWS[id].tab || id;
const SUB = {
  mine: ['mine', 'review', 'route'],
  my: ['my', 'savings', 'tools'],
};
function subNav(id) {
  const ids = SUB[tabOf(id)];
  if (!ids) return '';
  return `<nav class="subnav" aria-label="${VIEWS[tabOf(id)].label} 안의 화면">${ids
    .map((v) => `<a href="#${v}"${v === id ? ' aria-current="page"' : ''}>${icon(VIEWS[v].ic, 15)}<span>${VIEWS[v].label}</span></a>`)
    .join('')}</nav>`;
}

const main = document.getElementById('view');
const nav = document.getElementById('nav');
const foot = document.getElementById('foot');
nav.innerHTML = Object.entries(VIEWS)
  .filter(([, v]) => !v.tab)
  .map(([id, v]) => `<a href="#${id}" data-view="${id}">${icon(v.ic, 22)}<span>${v.label}</span></a>`)
  .join('');

let data = null;
const sheet = setupSheet(() => data);
setupPeek(() => data);
setupMotion(main);

function parseHash() {
  const [name, query] = location.hash.slice(1).split('?');
  // In-page anchors like #mine-plan stay on their view.
  const base = name.split('-')[0];
  return { id: VIEWS[base] ? base : 'home', params: new URLSearchParams(query || ''), anchor: name !== base ? name : null };
}

function footer() {
  foot.innerHTML = `<div class="foot-in">
    <div class="foot-top">
      <p class="foot-line">Find the<br><em>next table.</em></p>
      <div class="foot-cols">
        <div><p class="micro">Sites 체험단</p>${data.sites.map((s) => `<a href="${esc(s.myPage)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('')}</div>
        <div><p class="micro">Blog 블로그</p><a href="https://blog.naver.com/eenoeyh" target="_blank" rel="noopener">공뚜니의 먹짱일기</a><a href="#tools">도구</a></div>
        <div><p class="micro">Updated 업데이트</p><span>${esc(fmtMD(data.updatedAt))}</span><a href="#tools">백업</a></div>
      </div>
    </div>
    <p class="wordmark" aria-hidden="true">Gongttuni<i>.</i></p>
    <p class="foot-legal">© 2026 공뚜니의 먹짱일기. Seoul food diary.</p>
  </div>`;
}

let shownId = null;
function route({ keepScroll = false } = {}) {
  const { id, params, anchor } = parseHash();
  nav.querySelectorAll('a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.view === tabOf(id)));
  if (!data) return;
  if (anchor && shownId === id) {
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const y = window.scrollY;
  main.innerHTML = '';
  VIEWS[id].render(main, data, params);
  main.insertAdjacentHTML('afterbegin', subNav(id));
  shownId = id;
  if (keepScroll) { window.scrollTo(0, y); main.querySelectorAll('.reveal').forEach((el) => el.classList.add('in')); return; }
  main.focus({ preventScroll: true });
  if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ block: 'start' }));
  else window.scrollTo(0, 0);
  playEntrance(main);
}

async function loadData() {
  // Query string defeats any CDN or browser copy so a refresh always sees the latest deploy.
  const res = await fetch(`data/campaigns.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status);
  const raw = await res.json();
  return { ...raw, list: enrich(raw.campaigns) };
}

async function boot() {
  // A home-shaped placeholder: numbers appear once, after the data is in, never as a guess first.
  main.innerHTML = `<div class="skeleton" aria-busy="true" aria-label="현황을 불러오는 중">
    <div class="sk sk-title"></div><div class="sk sk-line"></div>
    <div class="sk-stats">${'<div class="sk sk-tile"></div>'.repeat(4)}</div>
    <div class="sk sk-head"></div>${'<div class="sk sk-row"></div>'.repeat(3)}
  </div>`;
  const loader = playLoader();
  try {
    data = await loadData();
  } catch {
    await loader;
    main.innerHTML = `<div class="empty">${icon('sync', 28)}<p>데이터를 불러오지 못했어요.<br>새로고침해 주세요.</p></div>`;
    return;
  }
  await loader;
  footer();
  afterLogin();
  route();
  startRecordSync();
}

const LOGIN_MSG = {
  ok: '네이버로 로그인했어요', denied: '이 계정은 이 현황판의 주인이 아니에요', cancel: '로그인을 취소했어요',
  unset: '네이버 로그인 설정이 아직 안 됐어요', state: '로그인이 만료됐어요. 다시 눌러 주세요',
};
/** Naver sends the browser to #my?login=...; say how it went and go back to where I started. */
function afterLogin() {
  const m = location.hash.match(/[?&]login=(\w+)/);
  if (!m) return;
  setTimeout(() => say(LOGIN_MSG[m[1]] || '로그인하지 못했어요. 다시 해 주세요'), 300);
  let back = null;
  try { back = sessionStorage.getItem('after-login'); sessionStorage.removeItem('after-login'); } catch { /* storage blocked */ }
  history.replaceState(null, '', m[1] === 'ok' && back ? back : '#my');
}

async function refresh(btn) {
  btn.disabled = true;
  btn.classList.add('is-busy');
  const before = JSON.stringify(data.campaigns);
  try {
    data = await loadData();
    setRefreshNote(JSON.stringify(data.campaigns) !== before ? '새 현황을 불러왔어요' : '이미 최신 현황이에요');
  } catch {
    setRefreshNote('불러오지 못했어요. 잠시 뒤 다시 눌러 주세요');
  }
  footer();
  route();
}

// ---------- toast ----------
const toast = document.createElement('div');
toast.className = 'toast';
toast.setAttribute('role', 'status');
document.body.appendChild(toast);
let toastTimer = 0;
function say(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

const COPY = {
  booking: (c) => [bookingMessage(c), '예약 문자를 복사했어요'],
  disclosure: (c) => [disclosure(c.site), '공정위 문구를 복사했어요'],
  hashtags: (c) => [hashtags(c), '해시태그를 복사했어요'],
  keywords: (c) => [[...(c.info?.titleKeywords || []), ...(c.info?.keywords || [])].join(', '), '키워드를 복사했어요'],
  info: (c) => [`폴더: inbox/${inboxFolder(c)}\n\n${infoMd(c)}`, '글 준비 메모를 복사했어요'],
};

// My records changed: rebuild derived fields and redraw in place.
onRecChange((key, quiet) => {
  if (!data) return;
  data = { ...data, list: enrich(data.campaigns) };
  route({ keepScroll: true });
  // Redrawing the sheet on a text field's blur would swallow the click that caused the blur.
  if (!quiet) sheet.refresh();
});

const find = (key) => data?.list.find((c) => c.key === key);

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action="refresh"]');
  if (btn && !btn.disabled) refresh(btn);
  const copy = e.target.closest('[data-copy]');
  if (copy) {
    const c = find(copy.dataset.key);
    if (!c) return;
    const [value, msg] = COPY[copy.dataset.copy](c);
    say((await copyText(value)) ? msg : '복사하지 못했어요');
  }
  const cal = e.target.closest('[data-ics]');
  if (cal) {
    const c = find(cal.dataset.ics);
    if (c) download(`${inboxFolder(c)}.ics`, ics([c]), 'text/calendar');
  }
  const mark = e.target.closest('[data-mark]');
  if (mark) {
    setRec(mark.dataset.key, { [mark.dataset.mark]: true });
    say(mark.dataset.mark === 'visited' ? '다녀온 곳으로 옮겼어요. 이제 리뷰 쓸 차례예요' : '사이트 등록 완료로 표시했어요');
  }
  const from = e.target.closest('[data-copy-from]');
  if (from) {
    const box = document.getElementById(from.dataset.copyFrom);
    if (box) say((await copyText(box.value)) ? '예약 문자를 복사했어요' : '복사하지 못했어요');
  }
  const sms = e.target.closest('[data-sms-from]');
  if (sms) {
    // Put the (possibly edited) message in the text app's body just before it opens.
    const box = document.getElementById(sms.dataset.smsFrom);
    const num = sms.getAttribute('href').replace(/^sms:/, '').split('?')[0];
    if (box) sms.setAttribute('href', `sms:${num}?body=${encodeURIComponent(box.value)}`);
  }
  const unfix = e.target.closest('[data-unfix]');
  if (unfix) {
    setRec(unfix.dataset.unfix, { nameFix: '', offerFix: '' });
    say('원래 문구로 돌렸어요');
  }
  const clear = e.target.closest('[data-post-clear]');
  if (clear && confirm('저장한 포스팅 링크를 지울까요?')) setRec(clear.dataset.postClear, { postUrl: '' });
});

document.addEventListener('change', (e) => {
  const t = e.target;
  const key = t.dataset?.key;
  if (!key) return;
  if (t.dataset.field) {
    const f = t.dataset.field;
    // Picking a date before any visit is saved also keeps the time field as typed.
    const quiet = f === 'note' || f === 'hours';
    const money = f === 'value' || f === 'extra';
    const v = money ? Number.parseInt(String(t.value).replace(/[^0-9]/g, ''), 10) || undefined : t.value.trim();
    // Same range as store.js sanitize; out of range would silently drop the saved amount.
    if (money && v !== undefined && !(v > 0 && v <= 10_000_000)) {
      t.value = getRec(key)[f] || '';
      say('금액은 1원부터 1,000만원까지 넣을 수 있어요');
      return;
    }
    if (f === 'phone' && v && !/^\s*\+?[0-9][0-9 -]{6,18}\s*$/.test(v)) {
      t.value = getRec(key).phone || '';
      say('전화번호는 숫자와 - 만 넣어 주세요');
      return;
    }
    setRec(key, { [f]: v }, { quiet });
    if (f === 'value') say(v ? '금액을 저장했어요' : '금액을 지웠어요');
    if (f === 'extra') say(v ? '더 낸 돈을 저장했어요' : '더 낸 돈을 지웠어요');
    if (f === 'phone') say(v ? '전화번호를 저장했어요' : '전화번호를 지웠어요');
    if (f === 'nameFix' || f === 'offerFix') say('고친 문구를 저장했어요');
    if (f === 'visit' && t.value) say('방문 날짜를 저장했어요');
  } else if (t.dataset.flag) {
    setRec(key, { [t.dataset.flag]: t.checked });
    if (t.dataset.flag === 'visited' && t.checked && !getRec(key).visit) say('방문 날짜도 넣어 두면 달력에 남아요');
  } else if (t.dataset.check) {
    toggleCheck(key, t.dataset.check);
  }
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-post]');
  if (!form) return;
  e.preventDefault();
  const url = cleanUrl(form.elements.url.value);
  if (!url) { form.querySelector('.post-error').hidden = false; return; }
  setRec(form.dataset.post, { postUrl: url, visited: true });
  say('리뷰 완료! 사이트에도 링크를 등록해 주세요');
});

window.addEventListener('hashchange', () => route());
boot();
