// 콘텐츠: upload the photos and videos I took at a selected shop and write the memo /post
// needs. Files land on the PC in review/<date>_<가게명>/contents/ through the PC server;
// on the Vercel copy this view only explains how to reach that server.
import { icon } from '../icons.js';
import { esc, fmtMDW, todayISO, sortByUrgency } from '../model.js';
import { copyText } from '../kit.js';
import { getSettings, saveSettings } from '../store.js';
import { MEMO_FIELDS, TAGS } from '../review-doc.js';
import { serverInfo, call, upload, fileUrl, setPin, PinError } from '../review-api.js';

const queue = []; // uploads in flight, kept across redraws: { id, key, name, p, error }
let redrawQueue = () => {};

const head = (sub) => `<header class="page-head reveal"><p class="micro">N°00 Contents</p>
  <h1 class="page-title"><em>Contents</em><span>콘텐츠</span></h1>
  <p class="muted small">${sub}</p></header>`;

export function renderReview(root, data, params) {
  root.innerHTML = `${head('다녀온 가게의 사진, 동영상, 메모를 PC의 블로그 폴더로 바로 보내요.')}<div id="rv"><div class="loading"><span class="spinner"></span>PC 서버 확인 중</div></div>`;
  const box = root.querySelector('#rv');
  serverInfo().then((info) => {
    if (!box.isConnected) return;
    if (!info) return remote(box, params);
    const key = params.get('key');
    (key ? page(box, data, key, params) : picker(box, data, info)).catch((e) => fail(box, e, () => renderReview(root, data, params)));
  });
}

function fail(box, e, retry) {
  if (e instanceof PinError) return pinGate(box, retry);
  box.innerHTML = `<div class="empty">${icon('alert', 28)}<p>${esc(e.message || 'PC 서버와 연결이 끊겼어요.')}<br>서버 창이 켜져 있는지 확인해 주세요.</p></div>`;
}

// ---------- not on the PC server ----------
function remote(box, params) {
  const { pcUrl } = getSettings();
  const hash = `#review${params.toString() ? `?${params}` : ''}`;
  box.innerHTML = `<div class="panel reveal in rv-remote">
    <h2 class="rv-h">${icon('folder', 20)}사진은 PC 서버로 올려요</h2>
    <ol class="rv-steps">
      <li>PC에서 <code>blog/review-server.cmd</code>를 두 번 눌러 켜요.</li>
      <li>휴대폰과 PC를 같은 Wi-Fi에 연결해요.</li>
      <li>서버 창의 <b>휴대폰에서</b> 주소를 아래에 한 번만 넣어 두면 돼요.</li>
    </ol>
    <label class="field-wrap"><span class="lbl">PC 주소</span><input id="pc-url" inputmode="url" placeholder="http://192.168.0.10:5180" value="${esc(pcUrl)}"></label>
    <a class="link-btn primary rv-go" id="pc-go" href="#">${icon('external', 15)}PC 서버로 열기</a>
    <p class="muted small">이 주소는 이 휴대폰에만 저장돼요. 집 밖에서는 열리지 않아요.</p>
  </div>`;
  const input = box.querySelector('#pc-url');
  const go = box.querySelector('#pc-go');
  const sync = () => {
    saveSettings({ pcUrl: input.value });
    const u = getSettings().pcUrl;
    go.href = u ? `${u}/${hash}` : '#';
    go.classList.toggle('is-off', !u);
  };
  input.addEventListener('input', sync);
  sync();
}

function pinGate(box, retry) {
  box.innerHTML = `<form class="panel reveal in rv-pin">
    <h2 class="rv-h">${icon('lock', 20)}PIN 6자리</h2>
    <p class="muted small">PC 서버 창에 보이는 PIN을 한 번만 넣으면 이 휴대폰을 기억해요.</p>
    <label class="field-wrap"><span class="lbl">PIN</span><input name="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required></label>
    <button class="link-btn primary" type="submit">${icon('check', 15)}연결</button>
    <p class="post-error" role="alert" hidden>PIN이 맞지 않아요.</p>
  </form>`;
  const form = box.querySelector('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setPin(form.elements.pin.value.trim());
    try { await call('auth'); retry(); } catch { form.querySelector('.post-error').hidden = false; }
  });
}

// ---------- which shop ----------
async function picker(box, data, info) {
  const made = new Map((await call('reviews')).map((r) => [r.key, r]));
  const mine = sortByUrgency(data.list.filter((c) => c.status === 'selected' || made.has(c.key)));
  const order = { write: 0, visit: 1, plan: 2, posted: 3 };
  mine.sort((a, b) => (order[a.stage] ?? 4) - (order[b.stage] ?? 4));
  const row = (c) => {
    const r = made.get(c.key);
    const chips = r
      ? `<span class="chip">${icon('image', 13)}사진 ${r.photos}</span>${r.videos ? `<span class="chip">${icon('video', 13)}동영상 ${r.videos}</span>` : ''}${r.missing.length ? '' : `<span class="chip good">${icon('check', 13)}준비 완료</span>`}`
      : '<span class="chip muted">아직 없음</span>';
    const date = r?.date || c.rec.visit || '';
    return `<li><a class="rv-row" href="#review?key=${encodeURIComponent(c.key)}${date ? `&date=${date}` : ''}">
      <span class="rv-row-main"><b>${esc(c.name)}</b><small>${date ? fmtMDW(date) : '방문일 미정'}</small></span>
      <span class="rv-row-chips">${chips}</span>${icon('chevronRight', 18)}</a></li>`;
  };
  box.innerHTML = `${info.local ? pcCard(info) : ''}
    <ul class="rv-list reveal in">${mine.map(row).join('') || '<li class="empty"><p>선정된 가게가 없어요.</p></li>'}</ul>`;
}

/** On the PC itself: the address and PIN to type on the phone. */
const pcCard = (info) => `<div class="panel rv-pc reveal in">
  <p class="plan-k">휴대폰에서 열 주소 (같은 Wi-Fi)</p>
  ${info.urls.map((u) => `<p class="rv-url"><code>${esc(u)}/#review</code></p>`).join('') || '<p class="muted small">Wi-Fi 주소를 찾지 못했어요.</p>'}
  <p class="plan-k">PIN <b class="rv-pinv">${esc(info.pin)}</b></p>
  <p class="muted small">저장 위치 <code>${esc(info.root)}</code></p></div>`;

// ---------- one shop ----------
async function page(box, data, key, params) {
  const c = data.list.find((x) => x.key === key);
  let v = await call(`review?key=${encodeURIComponent(key)}`);
  let date = v.manifest?.date || params.get('date') || c?.rec.visit || todayISO();
  const name = c?.name || v.manifest?.campaign.name || v.campaign?.name || '';

  box.innerHTML = `
  <a class="link-btn ghost rv-back" href="#review">${icon('chevronLeft', 15)}가게 목록</a>
  <section class="panel reveal in rv-top">
    <h2 class="rv-name">${esc(name)}</h2>
    <label class="field-wrap"><span class="lbl">방문일</span><input type="date" id="rv-date" value="${esc(date)}"></label>
    <p class="rv-path">${icon('folder', 15)}<code id="rv-path"></code></p>
    <div id="rv-ready"></div>
  </section>
  <section class="block rv-block">
    <label class="rv-drop">${icon('camera', 28)}<b>사진·동영상 올리기</b><span>여러 개를 한 번에 골라도 돼요</span>
      <input type="file" id="rv-file" accept="image/*,video/*" multiple></label>
    <ul class="rv-queue" id="rv-queue"></ul>
    <ul class="rv-files" id="rv-files"></ul>
  </section>
  <section class="block rv-block">
    <h3 class="sheet-sub">${icon('note', 16)}글쓰기 메모<span class="rv-saved muted small" id="rv-saved"></span></h3>
    <form class="rv-memo" id="rv-memo">${MEMO_FIELDS.map(memoField).join('')}</form>
  </section>`;

  const $ = (s) => box.querySelector(s);
  const memo = () => v.manifest?.memo || {};
  MEMO_FIELDS.forEach(([id]) => { $(`[name="${id}"]`).value = memo()[id] || ''; });

  const drawTop = () => {
    $('#rv-path').textContent = v.folder ? `review/${v.folder}/contents` : `review/${date}_${name.replace(/\s+/g, '')}/contents (첫 업로드 때 생겨요)`;
    const miss = v.folder ? v.missing : ['사진', ...MEMO_FIELDS.filter((f) => f[3]).map((f) => f[1])];
    $('#rv-ready').innerHTML = miss.length
      ? `<p class="plan-k">글 쓰기 전에 남은 것</p><div class="kw-row">${miss.map((m) => `<span class="kw">${esc(m)}</span>`).join('')}</div>`
      : `<div class="ok-line">${icon('check', 16)}글 쓸 준비가 끝났어요. PC에서 Claude에게 아래 명령을 보내세요.</div>
         <button type="button" class="link-btn primary" id="rv-cmd">${icon('copy', 15)}/post review/${esc(v.folder)}</button>`;
    $('#rv-cmd')?.addEventListener('click', async () => {
      await copyText(`/post review/${v.folder}`);
      $('#rv-cmd').lastChild.textContent = ' 복사했어요';
    });
  };
  const files = () => (v.manifest?.files || []).filter((f) => !f.trashed);
  const drawFiles = () => { $('#rv-files').innerHTML = files().map((f, i) => fileCard(v.folder, f, i, files().length)).join(''); };
  const apply = (next) => { v = next; date = v.manifest.date; drawTop(); };

  // One save at a time, in order, so a fast typist cannot overwrite a newer memo with an older one.
  let chain = Promise.resolve();
  const save = (json, { redraw = false } = {}) => {
    // The date as it is now; a server reply to an earlier save must not undo a newer choice.
    const asked = date;
    chain = chain.then(async () => {
      $('#rv-saved').textContent = '저장 중';
      try {
        const next = await call(`review?key=${encodeURIComponent(key)}`, { method: 'POST', json: { date: asked, ...json } });
        apply(next);
        if ($('#rv-date').value && $('#rv-date').value !== next.manifest.date) date = $('#rv-date').value;
        if (redraw) drawFiles();
        $('#rv-saved').textContent = '저장됨';
      } catch (e) {
        $('#rv-saved').textContent = e instanceof PinError ? 'PIN을 다시 넣어 주세요' : e.message;
      }
    });
    return chain;
  };

  // ---- memo: save while typing (debounced) and on leaving a field
  const timers = {};
  const later = (id, fn) => { clearTimeout(timers[id]); timers[id] = setTimeout(fn, 900); };
  const memoNow = () => Object.fromEntries(MEMO_FIELDS.map(([id]) => [id, $(`[name="${id}"]`).value]));
  $('#rv-memo').addEventListener('input', () => later('memo', () => save({ memo: memoNow() })));
  $('#rv-memo').addEventListener('change', () => { clearTimeout(timers.memo); save({ memo: memoNow() }); });

  // ---- date: renames the folder once it exists
  $('#rv-date').addEventListener('change', (e) => {
    if (!e.target.value) return;
    date = e.target.value;
    if (v.folder) save({}, { redraw: true }); else drawTop();
  });

  // ---- files: caption, tag, cover, order, trash
  $('#rv-files').addEventListener('input', (e) => {
    const cap = e.target.closest('[data-caption]');
    if (cap) later(`c:${cap.dataset.caption}`, () => save({ files: [{ name: cap.dataset.caption, caption: cap.value }] }));
  });
  $('#rv-files').addEventListener('change', (e) => {
    const tag = e.target.closest('[data-tag]');
    if (tag) save({ files: [{ name: tag.dataset.tag, tag: tag.value }] });
  });
  $('#rv-files').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const name = b.closest('[data-name]').dataset.name;
    const names = files().map((f) => f.name);
    const i = names.indexOf(name);
    if (b.dataset.act === 'cover') save({ files: [{ name, cover: !files()[i].cover }] }, { redraw: true });
    if (b.dataset.act === 'up' || b.dataset.act === 'down') {
      const j = b.dataset.act === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= names.length) return;
      [names[i], names[j]] = [names[j], names[i]];
      save({ order: names }, { redraw: true });
    }
    if (b.dataset.act === 'trash' && confirm('이 파일을 뺄까요? PC의 trash 폴더로 옮겨져요.')) save({ trash: name }, { redraw: true });
  });

  // ---- uploads: one at a time so a slow phone connection is not split many ways
  redrawQueue = () => {
    if (!$('#rv-queue')) return;
    $('#rv-queue').innerHTML = queue.filter((q) => q.key === key).map((q) => `<li class="${q.error ? 'bad' : ''}">
      <span>${esc(q.name)}</span><small>${q.error ? esc(q.error) : q.p >= 1 ? '정리 중' : `${Math.round(q.p * 100)}%`}</small>
      <i style="--p:${q.p}"></i></li>`).join('');
  };
  $('#rv-file').addEventListener('change', async (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    const jobs = picked.map((file) => ({ id: Math.random(), key, name: file.name, p: 0, file }));
    queue.push(...jobs);
    redrawQueue();
    for (const job of jobs) {
      try {
        const next = await upload({ key, date, file: job.file, onProgress: (p) => { job.p = p; redrawQueue(); } });
        queue.splice(queue.indexOf(job), 1);
        if (box.isConnected) { apply(next); drawFiles(); }
      } catch (err) {
        job.error = err.message;
      }
      redrawQueue();
    }
  });

  drawTop();
  drawFiles();
  redrawQueue();
}

function memoField([id, label, hint, req]) {
  const multi = ['menus', 'cons', 'free', 'tips'].includes(id);
  const ctl = multi
    ? `<textarea class="field" name="${id}" rows="${id === 'free' ? 5 : 3}" maxlength="3000" placeholder="${esc(hint)}"></textarea>`
    : `<input class="field" name="${id}" maxlength="300" placeholder="${esc(hint)}"${id === 'rating' ? ' inputmode="decimal"' : ''}>`;
  return `<label class="rv-field${multi ? ' wide' : ''}"><span>${esc(label)}${req ? '<i>필수</i>' : ''}</span>${ctl}</label>`;
}

function fileCard(folder, f, i, n) {
  const src = fileUrl(folder, f.name);
  const media = f.kind === 'video'
    ? `<video src="${esc(src)}#t=0.5" preload="metadata" muted playsinline controls></video>`
    : `<img src="${esc(src)}" alt="${esc(f.caption || f.name)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'rv-noimg',textContent:'미리보기 없음 (HEIC)'}))">`;
  return `<li class="rv-file${f.cover ? ' is-cover' : ''}" data-name="${esc(f.name)}">
    <div class="rv-media">${media}<span class="rv-no">${String(i + 1).padStart(2, '0')}</span>${f.cover ? `<span class="rv-cover">${icon('star', 12)}대표</span>` : ''}</div>
    <div class="rv-meta">
      <select class="field rv-tag" data-tag="${esc(f.name)}" aria-label="분류"><option value="">분류</option>${TAGS.map(([id, l]) => `<option value="${id}"${f.tag === id ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <input class="field" data-caption="${esc(f.name)}" value="${esc(f.caption || '')}" maxlength="300" placeholder="${f.kind === 'video' ? '이 영상 메모' : '이 사진 메모 (메뉴 이름, 느낌)'}">
      <div class="rv-acts">
        <button type="button" class="icon-btn${f.cover ? ' on' : ''}" data-act="cover" aria-label="대표 사진">${icon('star', 16)}</button>
        <button type="button" class="icon-btn" data-act="up" aria-label="앞으로"${i === 0 ? ' disabled' : ''}>${icon('up', 16)}</button>
        <button type="button" class="icon-btn" data-act="down" aria-label="뒤로"${i === n - 1 ? ' disabled' : ''}>${icon('down', 16)}</button>
        <button type="button" class="icon-btn" data-act="trash" aria-label="빼기">${icon('trash', 16)}</button>
      </div>
    </div>
  </li>`;
}
