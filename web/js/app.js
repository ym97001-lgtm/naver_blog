import { icon } from './icons.js';
import { enrich } from './model.js';
import { renderHome } from './views/home.js';
import { renderList } from './views/list.js';
import { renderCalendar } from './views/calendar.js';
import { renderMap } from './views/map.js';

const VIEWS = {
  home: { label: '홈', ic: 'home', render: renderHome },
  list: { label: '목록', ic: 'list', render: renderList },
  calendar: { label: '달력', ic: 'calendar', render: renderCalendar },
  map: { label: '지도', ic: 'map', render: renderMap },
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

async function boot() {
  main.innerHTML = '<div class="loading"><span class="spinner"></span>불러오는 중…</div>';
  try {
    const res = await fetch('data/campaigns.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const raw = await res.json();
    data = { ...raw, list: enrich(raw.campaigns) };
  } catch (e) {
    main.innerHTML = `<div class="empty">${icon('sync', 28)}<p>데이터를 불러오지 못했어요. 새로고침해 주세요.</p></div>`;
    return;
  }
  route();
}

window.addEventListener('hashchange', route);
boot();
