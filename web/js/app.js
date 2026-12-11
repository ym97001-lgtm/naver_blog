import { icon } from './icons.js';
import { enrich } from './model.js';
import { setRefreshNote } from './refresh-note.js';
import { renderHome } from './views/home.js';
import { renderList } from './views/list.js';
import { renderCalendar } from './views/calendar.js';

const VIEWS = {
  home: { label: '홈', ic: 'home', render: renderHome },
  list: { label: '목록', ic: 'list', render: renderList },
  calendar: { label: '달력', ic: 'calendar', render: renderCalendar },
};

const main = document.getElementById('view');
const nav = document.getElementById('nav');
nav.innerHTML = Object.entries(VIEWS)
  .map(([id, v]) => `<a href="#${id}" data-view="${id}">${icon(v.ic, 22)}<span>${v.label}</span></a>`)
  .join('');

let data = null;

function route() {
  const [name, query] = location.hash.slice(1).split('?');
  const id = VIEWS[name] ? name : 'home';
  nav.querySelectorAll('a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.view === id));
  if (!data) return;
  main.innerHTML = '';
  VIEWS[id].render(main, data, new URLSearchParams(query || ''));
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function loadData() {
  // Query string defeats any CDN or browser copy so a refresh always sees the latest deploy.
  const res = await fetch(`data/campaigns.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status);
  const raw = await res.json();
  return { ...raw, list: enrich(raw.campaigns) };
}

async function boot() {
  main.innerHTML = '<div class="loading"><span class="spinner"></span>불러오는 중…</div>';
  try {
    data = await loadData();
  } catch (e) {
    main.innerHTML = `<div class="empty">${icon('sync', 28)}<p>데이터를 불러오지 못했어요. 새로고침해 주세요.</p></div>`;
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

main.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="refresh"]');
  if (btn && !btn.disabled) refresh(btn);
});

window.addEventListener('hashchange', route);
boot();
