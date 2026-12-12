// 동선: selected places (and, if asked, ones still waiting for results) grouped by district,
// with a plain plot of where they sit and one route link per district, to plan several visits a day.
// No map key needed: the plot is drawn from the coordinates the crawler saved.
import { icon } from '../icons.js';
import { esc, fmtMDW, dLabel, districtOf, kmBetween } from '../model.js';
import { stageChip, naverMapUrl, secHead, emptyState } from '../components.js';

const NEAR_KM = 1.5;
const hasPos = (c) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && c.lat && c.lng;
const placeQuery = (c) => (c.address ? c.address : `${c.name} ${c.region || ''}`).trim();
/** Google Maps directions through up to 10 stops, in the order given. */
const routeUrl = (list) => `https://www.google.com/maps/dir/${list.slice(0, 10).map((c) => encodeURIComponent(placeQuery(c))).join('/')}`;

function plot(list) {
  const pts = list.filter(hasPos);
  if (pts.length < 2) return '';
  const lats = pts.map((c) => c.lat), lngs = pts.map((c) => c.lng);
  const [a, b, c0, d] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const W = 640, H = 360, P = 36;
  const sx = (d - c0) || 0.01, sy = (b - a) || 0.01;
  const s = Math.min((W - 2 * P) / sx, (H - 2 * P) / (sy * 1.25));
  const x = (c) => P + (c.lng - c0) * s + (W - 2 * P - sx * s) / 2;
  const y = (c) => H - P - (c.lat - a) * s * 1.25 - (H - 2 * P - sy * s * 1.25) / 2;
  const mine = pts.filter((c) => c.stage);
  return `<figure class="route-plot panel reveal">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="선정된 곳 ${mine.length}곳과 신청한 곳 ${pts.length - mine.length}곳의 위치. 아래 목록에 같은 내용이 있어요.">
      ${pts.filter((c) => !c.stage).map((c) => `<circle class="rp-wait" cx="${x(c).toFixed(1)}" cy="${y(c).toFixed(1)}" r="5"><title>${esc(c.name)} (발표 대기)</title></circle>`).join('')}
      ${mine.map((c) => `<g class="rp-mine"><circle cx="${x(c).toFixed(1)}" cy="${y(c).toFixed(1)}" r="8"><title>${esc(c.name)}</title></circle>
        <text x="${(x(c) + 12).toFixed(1)}" y="${(y(c) + 4).toFixed(1)}">${esc(c.name.length > 10 ? `${c.name.slice(0, 10)}…` : c.name)}</text></g>`).join('')}
    </svg>
    <figcaption class="muted small">위치만 보여 주는 그림이에요. 길과 거리는 지도 앱에서 확인해 주세요.</figcaption>
  </figure>`;
}

function nearPairs(list) {
  const pts = list.filter(hasPos);
  const out = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const km = kmBetween(pts[i], pts[j]);
    if (km <= NEAR_KM) out.push([pts[i], pts[j], km]);
  }
  return out.sort((p, q) => p[2] - q[2]);
}

function place(c) {
  const when = c.rec.visit ? `방문 ${fmtMDW(c.rec.visit)}` : c.stage ? `리뷰 마감 ${fmtMDW(c.reviewEnd)}` : c.announce ? `발표 ${fmtMDW(c.announce)}` : '';
  return `<li class="rt-place${c.stage ? '' : ' is-wait'}">
    <span class="rt-main"><button type="button" class="card-title" data-open="${esc(c.key)}">${esc(c.name)}</button>
      <small>${c.stage ? stageChip(c) : '<span class="chip muted">발표 대기</span>'}${when ? `<span>${when}</span>` : ''}${c.stage ? `<span>${dLabel(c.dday)}</span>` : ''}</small>
      ${c.address ? `<small class="rt-addr">${esc(c.address)}</small>` : ''}</span>
    <a class="link-btn" href="${esc(naverMapUrl(c))}" target="_blank" rel="noopener">${icon('map', 14)}지도</a>
  </li>`;
}

export function renderRoute(root, data, params) {
  const withWait = params.get('wait') === '1';
  const mine = data.list.filter((c) => c.stage && c.stage !== 'posted' && c.phase.id === 'review');
  const waiting = withWait ? data.list.filter((c) => c.phase.id === 'waiting' && (c.address || hasPos(c))) : [];
  const all = [...mine, ...waiting];
  const groups = new Map();
  for (const c of all) {
    const d = districtOf(c);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(c);
  }
  // Districts with places to go first, then by size.
  const order = [...groups].sort((p, q) => q[1].filter((c) => c.stage).length - p[1].filter((c) => c.stage).length || q[1].length - p[1].length);
  const pairs = nearPairs(all).filter(([p, q]) => p.stage || q.stage).slice(0, 6);

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Route</p><h1 class="page-title"><em>Route</em><span>동선</span></h1>
    <p class="muted small">가야 할 곳을 구별로 묶었어요. 같은 구에 있는 곳은 하루에 같이 다녀오기 좋아요.</p></header>
  <label class="toggle-pill${withWait ? ' on' : ''} rt-toggle"><input type="checkbox" id="rt-wait"${withWait ? ' checked' : ''}>${icon('bell', 15)}<span>발표 기다리는 곳도 같이 보기</span></label>
  ${all.length ? plot(all) : ''}
  ${pairs.length ? `<section class="block tight">${secHead(1, 'Close by', '가까운 곳끼리')}
    <ul class="rt-pairs reveal">${pairs.map(([p, q, km]) => `<li>${icon('pin', 15)}<span><b>${esc(p.name)}</b>와 <b>${esc(q.name)}</b></span><small>직선 ${km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`}</small>
      <a class="link-btn" href="${esc(routeUrl([p, q]))}" target="_blank" rel="noopener">${icon('external', 14)}길찾기</a></li>`).join('')}</ul></section>` : ''}
  <section class="block tight">${secHead(2, 'By district', '구별로 보기', `<span class="count-pill">${groups.size}곳</span>`)}
    ${order.length ? `<div class="rt-groups">${order.map(([d, list]) => `<article class="panel rt-group reveal">
      <header class="rt-head"><h3>${esc(d)}</h3><span class="count-pill">${list.length}곳</span>
        ${list.length > 1 ? `<a class="link-btn" href="${esc(routeUrl(list.filter((c) => c.stage).length > 1 ? list.filter((c) => c.stage) : list))}" target="_blank" rel="noopener">${icon('external', 14)}한 번에 길찾기</a>` : ''}</header>
      <ul class="rt-list">${list.map(place).join('')}</ul>
    </article>`).join('')}</div>` : emptyState('지금 가야 할 곳이 없어요.')}
  </section>`;

  root.querySelector('#rt-wait').addEventListener('change', (e) => {
    history.replaceState(null, '', e.target.checked ? '#route?wait=1' : '#route');
    renderRoute(root, data, new URLSearchParams(e.target.checked ? 'wait=1' : ''));
    root.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
  });
}
