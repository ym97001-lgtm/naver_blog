import { icon } from './icons.js';
import { enrich } from './model.js';
import { setRec, onRecChange, cleanUrl } from './store.js';
import { setRefreshNote } from './refresh-note.js';
import { setupSheet, setupPeek } from './sheet.js';
import { renderHome } from './views/home.js';
import { renderList } from './views/list.js';
import { renderCalendar } from './views/calendar.js';
import { renderMine } from './views/mine.js';

const VIEWS = {
  home: { label: '홈', ic: 'home', render: renderHome },
  list: { label: '목록', ic: 'list', render: renderList },
  calendar: { label: '달력', ic: 'calendar', render: renderCalendar },
  mine: { label: '내 체험', ic: 'user', render: renderMine },
};

const main = document.getElementById('view');
const nav = document.getElementById('nav');
nav.innerHTML = Object.entries(VIEWS)
  .map(([id, v]) => `<a href="#${id}" data-view="${id}">${icon(v.ic, 22)}<span>${v.label}</span></a>`)
  .join('');

let data = null;
const sheet = setupSheet(() => data);
setupPeek(() => data);

function parseHash() {
  const [name, query] = location.hash.slice(1).split('?');
  // In-page anchors like #mine-plan stay on their view.
  const base = name.split('-')[0];
  return { id: VIEWS[base] ? base : 'home', params: new URLSearchParams(query || ''), anchor: name !== base ? name : null };
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Big numbers count up from zero when a view first appears.
function countUp(root) {
  if (calm.matches) return;
  root.querySelectorAll('.stat-num, .stage-tile b').forEach((el) => {
    const end = Number(el.textContent);
    if (!Number.isFinite(end) || end <= 0) return;
    const t0 = performance.now(), dur = 700;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = String(Math.round(end * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    el.textContent = '0';
    requestAnimationFrame(tick);
  });
}

let enterTimer = 0;
function playEntrance() {
  main.classList.remove('is-entering');
  void main.offsetWidth; // restart the animation
  main.classList.add('is-entering');
  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => main.classList.remove('is-entering'), 1100);
  countUp(main);
}

let shownId = null;
function route({ keepScroll = false } = {}) {
  const { id, params, anchor } = parseHash();
  nav.querySelectorAll('a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.view === id));
  if (!data) return;
  if (anchor && shownId === id) {
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const y = window.scrollY;
  main.innerHTML = '';
  VIEWS[id].render(main, data, params);
  shownId = id;
  if (keepScroll) { window.scrollTo(0, y); return; }
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  playEntrance();
}

async function loadData() {
  // Query string defeats any CDN or browser copy so a refresh always sees the latest deploy.
  const res = await fetch(`data/campaigns.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status);
  const raw = await res.json();
  return { ...raw, list: enrich(raw.campaigns) };
}

async function boot() {
  main.innerHTML = '<div class="loading"><span class="spinner"></span>불러오는 중</div>';
  try {
    data = await loadData();
  } catch (e) {
    main.innerHTML = `<div class="empty">${icon('sync', 28)}<p>데이터를 불러오지 못했어요.<br>새로고침해 주세요.</p></div>`;
    return;
  }
  route();
}

async function refresh(btn) {
  btn.disabled = true;
  btn.classList.add('is-busy');
  const before = JSON.stringify(data.campaigns);
  try {
    data = await loadData();
    setRefreshNote(JSON.stringify(data.campaigns) !== before ? '새 현황을 불러왔어요' : '이미 최신 현황이에요');
  } catch (e) {
    setRefreshNote('불러오지 못했어요. 잠시 뒤 다시 눌러 주세요');
  }
  route();
}

// My records changed: rebuild derived fields and redraw in place.
onRecChange(() => {
  if (!data) return;
  data = { ...data, list: enrich(data.campaigns) };
  route({ keepScroll: true });
  sheet.refresh();
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="refresh"]');
  if (btn && !btn.disabled) refresh(btn);
  // Open the native date picker wherever the visit button is clicked.
  const visit = e.target.closest('.visit-btn');
  if (visit && e.target.tagName !== 'INPUT') {
    const input = visit.querySelector('input');
    try { input.showPicker(); } catch { input.focus(); }
  }
  const clear = e.target.closest('[data-post-clear]');
  if (clear && confirm('저장한 포스팅 링크를 지울까요?')) setRec(clear.dataset.postClear, { postUrl: '' });
});

document.addEventListener('change', (e) => {
  const input = e.target.closest('input[data-visit]');
  if (input) setRec(input.dataset.visit, { visit: input.value });
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-post]');
  if (!form) return;
  e.preventDefault();
  const url = cleanUrl(form.elements.url.value);
  if (!url) { form.querySelector('.post-error').hidden = false; return; }
  setRec(form.dataset.post, { postUrl: url });
});

window.addEventListener('hashchange', () => route());
boot();
