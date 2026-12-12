// Talks to the PC contents server (scripts/review/server.mjs). Every call is same-origin:
// the dashboard only has these endpoints when the PC server itself served the page.
const PIN_KEY = 'review-pin';

let info = null;
/** Server facts, or null when the page came from Vercel (no /api there). */
export function serverInfo() {
  info ||= fetch('api/ping', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.server === 'review' ? j : null))
    .catch(() => null);
  return info;
}

export function getPin() {
  try { return localStorage.getItem(PIN_KEY) || ''; } catch { return ''; }
}
export function setPin(pin) {
  try { localStorage.setItem(PIN_KEY, pin); } catch { /* storage blocked: the PIN is asked again next time */ }
}

export class PinError extends Error {}

export async function call(path, { method = 'GET', json } = {}) {
  const res = await fetch(`api/${path}`, {
    method,
    headers: { 'x-review-pin': getPin(), ...(json ? { 'Content-Type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : undefined,
    cache: 'no-store',
  });
  if (res.status === 401) throw new PinError('pin');
  if (res.status === 409) throw new Error('파일을 쓰는 중이에요. 업로드가 끝난 뒤 다시 해 주세요');
  if (!res.ok) throw new Error('저장 못 함. 서버 창이 켜져 있는지 확인해 주세요');
  return res.json();
}

/** PUT the raw file (no multipart) so the server can stream big videos straight to disk. */
export function upload({ key, date, file, onProgress }) {
  return new Promise((done, fail) => {
    const q = new URLSearchParams({ key, date, name: file.name, taken: String(file.lastModified || Date.now()) });
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `api/upload?${q}`);
    xhr.setRequestHeader('x-review-pin', getPin());
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status === 401) return fail(new PinError('pin'));
      if (xhr.status === 415) return fail(new Error('사진이나 동영상 파일만 올릴 수 있어요'));
      if (xhr.status !== 200) return fail(new Error(`올리지 못했어요 (${xhr.status})`));
      done(JSON.parse(xhr.responseText));
    };
    xhr.onerror = () => fail(new Error('PC 서버에 연결하지 못했어요'));
    xhr.send(file);
  });
}

export const fileUrl = (folder, name) =>
  `files/${encodeURIComponent(folder)}/contents/${encodeURIComponent(name)}?pin=${encodeURIComponent(getPin())}`;
