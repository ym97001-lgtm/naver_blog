// Small map picture with the shop's position, drawn from OpenStreetMap tiles (no key, no script).
// Exact positions get a pin; neighbourhood-level ones get a soft circle "이 근처".
import { esc } from './model.js';

const TILE = 256;
const ZOOM = 16;
const toPx = (lat, lng, z) => {
  const n = 2 ** z * TILE;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};

/** 3×3 tiles around the point, shifted so the point sits in the middle of the box. */
export function mapBox(c, naverUrl) {
  if (c.lat == null || c.lng == null) return '';
  const z = c.geoExact ? ZOOM : ZOOM - 1;
  const p = toPx(c.lat, c.lng, z);
  const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const left = (tx + dx) * TILE - p.x;
      const top = (ty + dy) * TILE - p.y;
      tiles.push(`<img src="https://tile.openstreetmap.org/${z}/${tx + dx}/${ty + dy}.png" alt="" loading="lazy" style="left:calc(50% + ${Math.round(left)}px);top:calc(50% + ${Math.round(top)}px)">`);
    }
  }
  const mark = c.geoExact
    ? '<span class="map-pin" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 22s-7.5-6.6-7.5-12.2a7.5 7.5 0 0 1 15 0C19.5 15.4 12 22 12 22Z" fill="currentColor" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="9.8" r="2.8" fill="#fff"/></svg></span>'
    : '<span class="map-area" aria-hidden="true"></span><span class="map-note">이 근처 (정확한 위치는 네이버 지도)</span>';
  return `<a class="mapbox" href="${esc(naverUrl)}" target="_blank" rel="noopener" aria-label="${esc(c.name)} 위치를 네이버 지도에서 보기">
    <span class="map-tiles">${tiles.join('')}</span>${mark}<span class="map-attr">© OpenStreetMap</span></a>`;
}

/**
 * Several shops on one map, numbered. The zoom is the closest one that keeps every shop
 * inside a box of about boxW × boxH pixels; tiles cover a wide strip so wide screens fill too.
 */
export function multiMap(items, { boxW = 330, boxH = 240, height = 300 } = {}) {
  const pts = items.filter((x) => x.c.lat != null && x.c.lng != null);
  if (!pts.length) return '';
  let z = 16;
  for (; z > 9; z--) {
    const px = pts.map((x) => toPx(x.c.lat, x.c.lng, z));
    const w = Math.max(...px.map((p) => p.x)) - Math.min(...px.map((p) => p.x));
    const h = Math.max(...px.map((p) => p.y)) - Math.min(...px.map((p) => p.y));
    if (w <= boxW && h <= boxH) break;
  }
  const px = pts.map((x) => toPx(x.c.lat, x.c.lng, z));
  const cx = (Math.max(...px.map((p) => p.x)) + Math.min(...px.map((p) => p.x))) / 2;
  const cy = (Math.max(...px.map((p) => p.y)) + Math.min(...px.map((p) => p.y))) / 2;
  const tx = Math.floor(cx / TILE), ty = Math.floor(cy / TILE);
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      tiles.push(`<img src="https://tile.openstreetmap.org/${z}/${tx + dx}/${ty + dy}.png" alt="" loading="lazy" style="left:calc(50% + ${Math.round((tx + dx) * TILE - cx)}px);top:calc(50% + ${Math.round((ty + dy) * TILE - cy)}px)">`);
    }
  }
  const marks = pts.map((x, i) => {
    const p = px[i];
    return `<button type="button" class="mm-pin mm-${x.tone || 'visit'}${x.c.geoExact ? '' : ' approx'}" data-open="${esc(x.c.key)}" style="left:calc(50% + ${Math.round(p.x - cx)}px);top:calc(50% + ${Math.round(p.y - cy)}px)" aria-label="${i + 1}. ${esc(x.c.name)}"><b>${i + 1}</b><span>${esc(x.c.name)}</span></button>`;
  });
  return `<div class="multimap" style="height:${height}px"><span class="map-tiles">${tiles.join('')}</span>${marks.join('')}<span class="map-attr">© OpenStreetMap</span></div>`;
}
