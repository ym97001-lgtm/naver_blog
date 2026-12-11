import { icon } from '../icons.js';
import { esc, fmtMD, dLabel } from '../model.js';
import { siteBadge, catTile } from '../components.js';
import { NAVER_MAP_KEY_ID } from '../../config.js';

const SEOUL = [37.5665, 126.978];
const CACHE_KEY = 'geo-cache-v1';
const naverSearch = (c) => `https://map.naver.com/p/search/${encodeURIComponent(c.address || c.name)}`;

let sdkPromise = null;
function loadSdk() {
  if (window.naver?.maps?.Service) return Promise.resolve();
  sdkPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(NAVER_MAP_KEY_ID)}&submodules=geocoder`;
    s.onload = () => (window.naver?.maps ? resolve() : reject(new Error('naver maps not available')));
    s.onerror = () => reject(new Error('naver maps script failed'));
    document.head.appendChild(s);
  });
  return sdkPromise;
}

const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
function geocode(address) {
  if (cache[address]) return Promise.resolve(cache[address]);
  return new Promise((resolve) => {
    naver.maps.Service.geocode({ query: address }, (status, res) => {
      const a = status === naver.maps.Service.Status.OK && res.v2.addresses[0];
      if (!a) return resolve(null);
      cache[address] = [Number(a.y), Number(a.x)];
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
      resolve(cache[address]);
    });
  });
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
      <a class="link-btn" href="${naverSearch(c)}" target="_blank" rel="noopener">${icon('map', 14)} 길찾기</a>
    </div>
  </div>`;
}

function markerHtml(c) {
  const main = c.phase.id === 'review';
  return `<div class="mk ${main ? 'mk-main' : 'mk-sub'}" title="${esc(c.name)}">${icon(c.category, main ? 18 : 14)}${main ? `<span class="mk-label">${esc(c.name)}</span>` : ''}</div>`;
}

function fallback(root, targets) {
  root.querySelector('.toggle').hidden = true;
  root.querySelector('#map').innerHTML = `<div class="map-setup">
    ${icon('map', 32)}
    <h2>네이버 지도 키가 아직 없어요</h2>
    <p class="muted">NCP 콘솔에서 Maps 애플리케이션을 만들고 <code>web/config.js</code>에 Client ID를 넣으면 지도에 핀이 표시돼요.</p>
  </div>`;
  root.querySelector('#map-list').innerHTML = targets
    .map((c) => `<li>${catTile(c.category)}<span class="day-main"><b>${esc(c.name)}</b><small>${esc(c.address || '')}</small></span>
      <a class="link-btn" href="${naverSearch(c)}" target="_blank" rel="noopener">${icon('map', 14)} 네이버 지도</a></li>`)
    .join('');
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

  if (!NAVER_MAP_KEY_ID) return fallback(root, go);

  loadSdk().then(() => {
    const map = new naver.maps.Map('map', { center: new naver.maps.LatLng(...SEOUL), zoom: 11, zoomControl: true });
    const info = new naver.maps.InfoWindow({ content: '', borderWidth: 0, backgroundColor: 'transparent', disableAnchor: true, pixelOffset: new naver.maps.Point(0, -8) });
    const markers = new Map();
    naver.maps.Event.addListener(map, 'click', () => info.close());

    const open = (c, m) => { info.setContent(infoHtml(c, sites)); info.open(map, m); };
    async function place(c) {
      if (markers.has(c.key)) return markers.get(c.key);
      const pos = c.lat && c.lng ? [c.lat, c.lng] : c.address ? await geocode(c.address) : null;
      if (!pos) return null;
      const main = c.phase.id === 'review';
      const m = new naver.maps.Marker({
        position: new naver.maps.LatLng(...pos), map, zIndex: main ? 100 : 10,
        icon: { content: markerHtml(c), anchor: new naver.maps.Point(main ? 20 : 13, main ? 46 : 30) },
      });
      naver.maps.Event.addListener(m, 'mouseover', () => open(c, m));
      naver.maps.Event.addListener(m, 'click', () => open(c, m));
      markers.set(c.key, m);
      return m;
    }

    root.querySelector('#map-list').innerHTML = go
      .map((c) => `<li><button class="row-btn" data-key="${esc(c.key)}">${catTile(c.category)}<span class="day-main"><b>${esc(c.name)}</b><small>리뷰 마감 ${fmtMD(c.reviewEnd)} · ${dLabel(c.dday)}</small></span></button></li>`)
      .join('') || '<li class="muted">선정된 캠페인이 없어요.</li>';
    root.querySelector('#map-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-key]'); if (!b) return;
      const c = go.find((x) => x.key === b.dataset.key); const m = await place(c);
      if (m) { map.panTo(m.getPosition()); open(c, m); }
    });

    Promise.all(go.map(place)).then(() => {
      const focus = go.find((c) => c.key === params.get('focus')) || (go.length === 1 ? go[0] : null);
      const m = focus && markers.get(focus.key);
      if (m) { map.setCenter(m.getPosition()); map.setZoom(15); open(focus, m); }
    });

    root.querySelector('#show-pending').addEventListener('change', async (e) => {
      if (!e.target.checked) {
        pending.forEach((c) => { markers.get(c.key)?.setMap(null); markers.delete(c.key); });
        return;
      }
      for (const c of pending) { if (!e.target.checked) break; await place(c); } // sequential: geocoder rate limit
    });
  }).catch(() => fallback(root, go));
}
