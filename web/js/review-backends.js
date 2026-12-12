// Where the contents page stores things. Three backends with one interface:
//   cloud — signed in with Naver, or this device joined with a 기기 연결 code: files go to the
//           private Blob store from anywhere, and the PC copies them into blog/review/
//           (scripts/review/sync.mjs).
//   local — the page was opened from the PC contents server on home Wi-Fi.
//   demo  — neither: try the whole page in this tab; nothing leaves the browser and it is gone
//           when the tab closes.
// The page never needs to know which one it got.
import { whoAmI, cloudCall } from './cloud.js';
import { serverInfo, call, upload as localUpload, fileUrl } from './review-api.js';
import { MEMO_FIELDS, missing } from './review-doc.js';

const MULTIPART_FROM = 50 * 1024 * 1024;
const kindOf = (file) => (file.type.startsWith('video/') || /\.(mp4|mov|m4v|3gp|webm)$/i.test(file.name) ? 'video' : 'image');
const safeName = (n) => n.normalize('NFC').replace(/[\\/:*?"<>|#%\s]+/g, '_').slice(-100) || 'file';

/** Small JPEG preview made in the browser, kept in the cloud after the original moves to the PC. */
async function thumbnail(file) {
  if (kindOf(file) !== 'image') return null;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.75));
  } catch {
    return null; // HEIC on Android and other formats the browser cannot draw
  }
}

function cloudBackend(me) {
  let blobUpload = null;
  const lib = async () => (blobUpload ||= (await import('../vendor/blob-client.js')).upload);
  return {
    kind: 'cloud',
    me,
    list: () => cloudCall('reviews'),
    get: (key) => cloudCall(`review?key=${encodeURIComponent(key)}`),
    save: (key, json) => cloudCall(`review?key=${encodeURIComponent(key)}`, { method: 'POST', json }),
    id: (f) => f.pathname,
    patch: (f, more) => ({ pathname: f.pathname, ...more }),
    src: (f) => f.thumbSrc || (f.kind === 'image' ? f.src : null),
    videoSrc: (f) => (f.kind === 'video' ? f.src : null),
    folder: (v) => v.manifest?.pcFolder || null,
    where: (v) => (v.manifest?.pcFolder ? `review/${v.manifest.pcFolder}/contents (PC에 옮겨짐, 새 파일은 PC 동기화 때 추가)` : '클라우드에 저장됨. PC 동기화 때 review/<방문일>_<가게명>/contents 로 옮겨져요'),
    /** Sends the file; returns the change to save into the shop's record (the page queues it). */
    async upload({ key, file, onProgress }) {
      const up = await lib();
      const base = `inbox/${key}`;
      const name = safeName(file.name);
      const r = await up(`${base}/files/${name}`, file, {
        access: 'private',
        handleUploadUrl: 'api/upload',
        multipart: file.size > MULTIPART_FROM,
        onUploadProgress: (e) => onProgress(e.percentage / 100 * 0.95),
      });
      let thumb = null;
      const small = await thumbnail(file);
      // The preview is a nicety: losing it must not lose the original that is already uploaded.
      if (small) thumb = await up(`${base}/thumbs/${name}.jpg`, small, { access: 'private', handleUploadUrl: 'api/upload', contentType: 'image/jpeg' }).then((t) => t.pathname, () => null);
      onProgress(1);
      return { add: [{ pathname: r.pathname, name: file.name, kind: kindOf(file), size: file.size, taken: file.lastModified, thumb }] };
    },
  };
}

function localBackend(info) {
  return {
    kind: 'local',
    info,
    list: () => call('reviews'),
    get: (key) => call(`review?key=${encodeURIComponent(key)}`),
    save: (key, json) => call(`review?key=${encodeURIComponent(key)}`, { method: 'POST', json }),
    id: (f) => f.name,
    patch: (f, more) => ({ name: f.name, ...more }),
    src: (f, v) => (f.kind === 'image' ? fileUrl(v.folder, f.name) : null),
    videoSrc: (f, v) => (f.kind === 'video' ? fileUrl(v.folder, f.name) : null),
    folder: (v) => v.folder || null,
    where: (v, date, name) => (v.folder ? `review/${v.folder}/contents` : `review/${date}_${name.replace(/\s+/g, '')}/contents (첫 업로드 때 생겨요)`),
    // The PC server records the file itself while receiving it, so there is nothing left to save.
    upload: async ({ key, date, file, onProgress }) => ({ done: await localUpload({ key, date, file, onProgress }) }),
  };
}

// Demo: same shapes as the cloud answers, kept in memory for this tab only.
const demoStore = new Map();
function demoBackend(me) {
  const empty = (key) => ({ version: 1, key, date: '', campaign: null, memo: {}, files: [] });
  const view = (m) => ({ demo: true, manifest: m, missing: missing(m) });
  return {
    kind: 'demo',
    me,
    list: async () => [...demoStore.values()].map((m) => {
      const files = m.files.filter((f) => !f.trashed);
      return { key: m.key, date: m.date, photos: files.filter((f) => f.kind === 'image').length, videos: files.filter((f) => f.kind === 'video').length, missing: missing(m) };
    }),
    get: async (key) => view(demoStore.get(key) || empty(key)),
    async save(key, b) {
      const m = structuredClone(demoStore.get(key) || empty(key));
      if (b.campaign && !m.campaign) m.campaign = b.campaign;
      if (b.date) m.date = b.date;
      if (b.memo) for (const [id] of MEMO_FIELDS) if (id in b.memo) m.memo[id] = String(b.memo[id] || '').slice(0, 3000);
      for (const a of b.add || []) m.files.push({ ...a, tag: '', caption: '', cover: false });
      for (const p of b.files || []) {
        const f = m.files.find((x) => x.name === p.name);
        if (!f) continue;
        if ('caption' in p) f.caption = p.caption;
        if ('tag' in p) f.tag = p.tag;
        if ('cover' in p) { if (p.cover) m.files.forEach((x) => { x.cover = false; }); f.cover = Boolean(p.cover); }
      }
      if (Array.isArray(b.order)) { const pos = new Map(b.order.map((n, i) => [n, i])); m.files.sort((x, y) => (pos.get(x.name) ?? 1e9) - (pos.get(y.name) ?? 1e9)); }
      if (b.trash) { const f = m.files.find((x) => x.name === b.trash); if (f) { f.trashed = true; f.cover = false; } }
      if (!m.date) m.date = new Date().toISOString().slice(0, 10);
      m.updated = new Date().toISOString();
      demoStore.set(key, m);
      return view(m);
    },
    id: (f) => f.name,
    patch: (f, more) => ({ name: f.name, ...more }),
    src: (f) => (f.kind === 'image' ? f.url : null),
    videoSrc: (f) => (f.kind === 'video' ? f.url : null),
    folder: () => null,
    where: () => '체험 모드: 이 기기 화면에만 있고, 창을 닫으면 사라져요',
    async upload({ key, file, onProgress }) {
      onProgress(0.5);
      const taken = demoStore.get(key)?.files.map((f) => f.name) || [];
      let name = file.name;
      for (let i = 2; taken.includes(name); i++) name = `${i}_${file.name}`;
      onProgress(1);
      return { add: [{ name, kind: kindOf(file), size: file.size, taken: file.lastModified, url: URL.createObjectURL(file) }] };
    },
  };
}

/** Cloud when signed in or linked, else the PC server when the page came from it, else the demo. */
export async function pickBackend({ demo = false } = {}) {
  const me = await whoAmI();
  if (me?.user) return cloudBackend(me);
  const info = await serverInfo();
  if (info) return localBackend(info);
  return demo ? demoBackend(me) : { kind: 'none', me };
}
