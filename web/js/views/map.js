import { icon } from '../icons.js';
import { esc, fmtMD, dLabel } from '../model.js';
import { siteBadge, catTile } from '../components.js';
import { GOOGLE_MAPS_API_KEY, GOOGLE_MAP_ID } from '../../config.js';

const SEOUL = { lat: 37.5665, lng: 126.978 };
const CACHE_KEY = 'geo-cache-v1'; // [lat, lng] per address
const gmapsSearch = (c) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address || c.name)}`;
const gmapsRoute = (c) => `https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=${encodeURIComponent(c.address || c.name)}`;

let sdkPromise = null;
function loadSdk() {
  if (window.google?.maps?.importLibrary) return Promise.resolve();
  sdkPromise ||= new Promise((resolve, reject) => {
    window.__gmapsReady = resolve;
    const s = document.createElement('script');
    const q = new URLSearchParams({ key: GOOGLE_MAPS_API_KEY, v: 'weekly', language: 'ko', region: 'KR', loading: 'async', callback: '__gmapsReady' });
    s.src = `https://maps.googleapis.com/maps/api/js?${q}`;
    s.async = true;
    s.onerror = () => { sdkPromise = null; reject(new Error('google maps script failed')); };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
async function geocode(geocoder, address) {
  if (cache[address]) return cache[address];
  try {
    const { results } = await geocoder.geocode({ address, region: 'KR' });
    const loc = results[0]?.geometry.location;
    if (!loc) return null;
    cache[address] = [loc.lat(), loc.lng()];
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    return cache[address];
  } catch {
    return null; // ZERO_RESULTS or quota: leave the place off the map
  }
}

function infoHtml(c, sites) {
  const review = c.phase.id === 'review';
  return `<div class="map-info">
    <div class="map-info-head">${catTile(c.category)}<div><div class="card-meta">${siteBadge(c.site, sites)}</div><b>${esc(c.name)}</b></div></div>
    <dl>
      <dt>${icon('clock', 14)} ${review ? '리뷰 기한' : '발표'}</dt>
      <dd>${review ? `${fmtMD(c.reviewStart)} ~ <b>${fmtMD(c.reviewEnd)}</b>` : `<b>${fmtMD(c.announce)}</b>`} <span class="dday phase-${c.phase.id}">${dLabel(c.dday)}</span></dd>
      <dt>${icon('gift', 14)} 체험권</dt><dd>${esc(c.offer)}</dd>
      <dt>${icon('pin', 14)} 주소</dt><dd>${esc(c.address || '-')}</dd>
    </dl>
    <div class="go-actions">
      <a class="link-btn primary" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('external', 14)} 캠페인 페이지</a>
      <a class="link-btn" href="${gmapsRoute(c)}" target="_blank" rel="noopener">${icon('map', 14)} 길찾기</a>
    </div>
  </div>`;
}

function markerEl(c) {
  const main = c.phase.id === 'review';
  const el = document.createElement('div');
  el.className = main ? 'mk-anchor mk-anchor-main' : 'mk-anchor mk-anchor-sub';
  el.innerHTML = `<div class="mk ${main ? 'mk-main' : 'mk-sub'}" title="${esc(c.name)}">${icon(c.category, main ? 18 : 14)}${main ? `<span class="mk-label">${esc(c.name)}</span>` : ''}</div>`;
  return el;
}

function fallback(root, targets, reason) {
  root.querySelector('.toggle').hidden = true;
  const msg = reason === 'auth'
    ? ['구글 지도 키를 쓸 수 없어요', '키가 틀렸거나, 결제 계정·Maps JavaScript API가 켜져 있지 않거나, 이 주소가 키의 웹사이트 제한에 없어요.']
    : ['구글 지도 키가 아직 없어요', 'Google Cloud 콘솔에서 API 키를 만들고 <code>web/config.js</code>에 넣으면 지도에 핀이 표시돼요.'];
  root.querySelector('#map').innerHTML = `<div class="map-setup">
    ${icon('map', 32)}
    <h2>${msg[0]}</h2>
    <p class="muted">${msg[1]}</p>
  </div>`;
  root.querySelector('#map-list').innerHTML = targets
    .map((c) => `<li>${catTile(c.category)}<span class="day-main"><b>${esc(c.name)}</b><small>${esc(c.address || '')}</small></span>
      <a class="link-btn" href="${gmapsSearch(c)}" target="_blank" rel="noopener">${icon('map', 14)} 구글 지도</a></li>`)
    .join('');
}

async function drawMap(root, { go, pending, sites }, params) {
  const [{ Map, InfoWindow }, { AdvancedMarkerElement }, { Geocoder }] = await Promise.all(
    ['maps', 'marker', 'geocoding'].map((lib) => google.maps.importLibrary(lib)),
  );
  const map = new Map(root.querySelector('#map'), {
    center: SEOUL, zoom: 11, mapId: GOOGLE_MAP_ID,
    mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false,
  });
  const info = new InfoWindow({ headerDisabled: true });
  const geocoder = new Geocoder();
  const markers = new globalThis.Map();
  map.addListener('click', () => info.close());

  const open = (c, m) => { info.setContent(infoHtml(c, sites)); info.open({ map, anchor: m }); };
  async function place(c) {
    if (markers.has(c.key)) return markers.get(c.key);
    const pos = c.lat && c.lng ? [c.lat, c.lng] : c.address ? await geocode(geocoder, c.address) : null;
    if (!pos) return null;
    const main = c.phase.id === 'review';
    const m = new AdvancedMarkerElement({
      map, position: { lat: pos[0], lng: pos[1] }, content: markerEl(c), title: c.name, zIndex: main ? 100 : 10, gmpClickable: true,
    });
    m.addListener('gmp-click', () => open(c, m));
    m.content.addEventListener('mouseenter', () => open(c, m));
    markers.set(c.key, m);
    return m;
  }

  root.querySelector('#map-list').innerHTML = go
    .map((c) => `<li><button class="row-btn" data-key="${esc(c.key)}">${catTile(c.category)}<span class="day-main"><b>${esc(c.name)}</b><small>리뷰 마감 ${fmtMD(c.reviewEnd)} · ${dLabel(c.dday)}</small></span></button></li>`)
    .join('') || '<li class="muted">선정된 캠페인이 없어요.</li>';
  root.querySelector('#map-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    const c = go.find((x) => x.key === b.dataset.key); const m = await place(c);
    if (m) { map.panTo(m.position); open(c, m); }
  });

  await Promise.all(go.map(place));
  const focus = go.find((c) => c.key === params.get('focus')) || (go.length === 1 ? go[0] : null);
  const fm = focus && markers.get(focus.key);
  if (fm) { map.setCenter(fm.position); map.setZoom(15); open(focus, fm); }

  root.querySelector('#show-pending').addEventListener('change', async (e) => {
    if (!e.target.checked) {
      pending.forEach((c) => { const m = markers.get(c.key); if (m) m.map = null; markers.delete(c.key); });
      return;
    }
    for (const c of pending) { if (!e.target.checked) break; await place(c); } // sequential: geocoder rate limit
  });
}

export function renderMap(root, { list, sites }, params) {
  const go = list.filter((c) => c.phase.id === 'review');
  const pending = list.filter((c) => (c.phase.id === 'open' || c.phase.id === 'waiting') && (c.address || c.lat));
  root.innerHTML = `
  <header class="view-head"><h1>${icon('map', 22)} 지도</h1>
    <label class="toggle"><input type="checkbox" id="show-pending"><span>신청한 곳도 보기 (${pending.length})</span></label>
  </header>
  <div class="map-wrap"><div id="map" class="map"></div>
    <aside class="panel map-side"><h2 class="small-title">${icon('pen', 16)} 가야 할 곳 ${go.length}</h2><ul class="day-list" id="map-list"></ul></aside>
  </div>`;

  if (!GOOGLE_MAPS_API_KEY) return fallback(root, go);

  window.gm_authFailure = () => fallback(root, go, 'auth'); // Google calls this on a rejected key
  loadSdk().then(() => drawMap(root, { go, pending, sites }, params)).catch(() => fallback(root, go));
}
