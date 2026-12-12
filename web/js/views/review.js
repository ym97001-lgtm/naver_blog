// 콘텐츠: upload the photos and videos I took at a selected shop and write the memo /post
// needs. Signed in on the website, files go to the cloud from anywhere and the PC copies them
// into review/<date>_<가게명>/contents/. Opened from the PC server, they go there directly.
import { icon } from '../icons.js';
import { esc, fmtMDW, todayISO, sortByUrgency } from '../model.js';
import { copyText } from '../kit.js';
import { infoMd } from '../review-doc.js';
import { getSettings, saveSettings } from '../store.js';
import { MEMO_FIELDS, TAGS } from '../review-doc.js';
import { setPin, call, PinError } from '../review-api.js';
import { pickBackend } from '../review-backends.js';

const queue = []; // uploads in flight, kept across redraws: { key, name, p, error }
let redrawQueue = () => {};

const head = (sub) => `<header class="page-head reveal"><p class="micro">N°00 Contents</p>
  <h1 class="page-title"><em>Contents</em><span>콘텐츠</span></h1>
  <p class="muted small">${sub}</p></header>`;

export function renderReview(root, data, params) {
  root.innerHTML = `${head('다녀온 가게의 사진, 동영상, 메모를 가게별로 모아요. 모은 것은 PC의 블로그 폴더로 옮겨져요.')}<div id="rv"><div class="loading"><span class="spinner"></span>불러오는 중</div></div>`;
  const box = root.querySelector('#rv');
  pickBackend({ demo: params.get('demo') === '1' }).then((be) => {
    if (!box.isConnected) return;
    if (be.kind === 'none') return signIn(box, be.me, params);
    const key = params.get('key');
    const run = key ? page(box, data, be, key, params) : picker(box, data, be);
    if (be.kind === 'demo') run.then(() => box.insertAdjacentHTML('afterbegin', demoBanner()));
    run.catch((e) => fail(box, e, () => renderReview(root, data, params)));
  });
}

function fail(box, e, retry) {
  if (e instanceof PinError) return pinGate(box, retry);
  box.innerHTML = `<div class="empty">${icon('alert', 28)}<p>${esc(e.message || '연결이 끊겼어요.')}<br>잠시 뒤 다시 열어 주세요.</p></div>`;
}

/** The demo keeps the same links, with demo=1 carried along. */
const demoBanner = () => `<div class="rv-demo-banner" role="note">${icon('alert', 16)}<span><b>체험 모드</b>예요. 올린 사진과 메모는 이 창에만 있고 저장되지 않아요. 진짜로 쓰려면 <a class="text-link" href="#my">마이</a>에서 기기 연결이나 네이버 로그인을 해 주세요.</span></div>`;

// ---------- not signed in ----------
function signIn(box, me, params) {
  const back = `#review${params.toString() ? `?${params}` : ''}`;
  const ready = me?.configured;
  const { pcUrl } = getSettings();
  const demo = new URLSearchParams(params);
  demo.set('demo', '1');
  box.innerHTML = `<div class="panel reveal in rv-remote rv-first">
    <h2 class="rv-h">${icon('camera', 20)}먼저 둘러보기</h2>
    <p class="muted small">연결 없이도 사진·동영상 올리기, 메모, 글 재료 만들기를 그대로 써 볼 수 있어요. 체험 모드에서는 아무것도 저장되지 않아요.</p>
    <a class="link-btn primary" href="#review?${demo}">${icon('arrow', 15)}체험 모드로 열기</a>
  </div>
  <div class="panel reveal in rv-remote">
    <h2 class="rv-h">${icon('sync', 20)}기기 연결로 바로 쓰기</h2>
    <p class="muted small">네이버 로그인 설정 전에도, 마이에서 기기 연결을 하면 휴대폰 어디서든 사진을 올리고 PC로 옮길 수 있어요.</p>
    <a class="link-btn" href="#my">${icon('user', 15)}마이에서 기기 연결</a>
  </div>
  <div class="panel reveal in rv-remote">
    <h2 class="rv-h">${icon('lock', 20)}네이버로 로그인하면 어디서든 올려요</h2>
    <p class="muted small">로그인은 한 번이면 이 휴대폰이 30일 동안 기억해요. 사진은 나만 볼 수 있는 저장소에 들어갔다가 PC로 옮겨져요.</p>
    ${ready
      ? `<a class="link-btn primary rv-go" href="api/auth/naver" data-back="${esc(back)}">${icon('user', 15)}네이버로 로그인</a>`
      : `<p class="warn-line">${icon('alert', 15)}네이버 로그인 설정이 아직 끝나지 않았어요.</p>`}
  </div>
  <form class="panel reveal in rv-remote rv-alt" id="rv-pc">
    <p class="plan-k">집 Wi-Fi에서 PC 서버로 올리기</p>
    <p class="muted small">PC에서 <code>review-server.cmd</code>를 켜면 창에 주소가 나와요. 한 번 넣으면 이 기기가 기억해요.</p>
    <label class="field-wrap"><span class="lbl">PC 주소</span><input name="pc" inputmode="url" placeholder="192.168.0.10:5180" value="${esc(pcUrl)}"></label>
    <button class="link-btn" type="submit">${icon('link', 15)}PC 서버로 열기</button>
  </form>`;
  box.querySelector('#rv-pc [name=pc]').addEventListener('input', (e) => e.target.setCustomValidity(''));
  box.querySelector('#rv-pc').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings({ pcUrl: e.currentTarget.elements.pc.value });
    const url = getSettings().pcUrl;
    if (url) location.href = `${url}/${back}`;
    else e.currentTarget.elements.pc.setCustomValidity('주소 형식이 달라요'), e.currentTarget.reportValidity();
  });
  box.querySelector('[data-back]')?.addEventListener('click', (e) => {
    // Come back to the same shop after Naver sends the browser home.
    try { sessionStorage.setItem('after-login', e.currentTarget.dataset.back); } catch { /* storage blocked: land on 마이 */ }
  });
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
async function picker(box, data, be) {
  const made = new Map((await be.list()).map((r) => [r.key, r]));
  const order = { write: 0, visit: 1, plan: 2, posted: 3 };
  const mine = sortByUrgency(data.list.filter((c) => c.status === 'selected' || made.has(c.key)))
    .sort((a, b) => (order[a.stage] ?? 4) - (order[b.stage] ?? 4));
  const row = (c) => {
    const r = made.get(c.key);
    const chips = r
      ? `<span class="chip">${icon('image', 13)}사진 ${r.photos}</span>${r.videos ? `<span class="chip">${icon('video', 13)}동영상 ${r.videos}</span>` : ''}${r.missing.length ? '' : `<span class="chip good">${icon('check', 13)}준비 완료</span>`}`
      : '<span class="chip muted">아직 없음</span>';
    const date = r?.date || c.rec.visit || '';
    return `<li><a class="rv-row" href="#review?key=${encodeURIComponent(c.key)}${date ? `&date=${date}` : ''}${be.kind === 'demo' ? '&demo=1' : ''}">
      <span class="rv-row-main"><b>${esc(c.name)}</b><small>${date ? fmtMDW(date) : '방문일 미정'}</small></span>
      <span class="rv-row-chips">${chips}</span>${icon('chevronRight', 18)}</a></li>`;
  };
  box.innerHTML = `${be.kind === 'local' && be.info.local ? pcCard(be.info) : ''}${be.kind === 'cloud' ? `<p class="muted small rv-who">${icon('user', 14)}로그인 계정: ${esc(be.me.user.nick || '네이버')}</p>` : ''}
    <ul class="rv-list reveal in">${mine.map(row).join('') || '<li class="empty"><p>선정된 가게가 없어요.</p></li>'}</ul>`;
}

/** On the PC itself: the address and PIN to type on the phone. */
const pcCard = (info) => `<div class="panel rv-pc reveal in">
  <p class="plan-k">휴대폰에서 열 주소 (같은 Wi-Fi)</p>
  ${info.urls.map((u) => `<p class="rv-url"><code>${esc(u)}/#review</code></p>`).join('') || '<p class="muted small">Wi-Fi 주소를 찾지 못했어요.</p>'}
  <p class="plan-k">PIN <b class="rv-pinv">${esc(info.pin)}</b></p>
  <p class="muted small">저장 위치 <code>${esc(info.root)}</code></p></div>`;

/** Campaign fields the cloud keeps so info.md can be written on the PC later. */
const campaignOf = (c) => (c ? { key: c.key, name: c.name, site: c.site, category: c.category, address: c.address, region: c.region, offer: c.offer, reviewEnd: c.reviewEnd, url: c.url, info: c.info } : null);

// ---------- one shop ----------
async function page(box, data, be, key, params) {
  const c = data.list.find((x) => x.key === key);
  let v = await be.get(key);
  let date = v.manifest?.date || params.get('date') || c?.rec.visit || todayISO();
  const name = c?.name || v.manifest?.campaign?.name || v.campaign?.name || '';

  box.innerHTML = `
  <a class="link-btn ghost rv-back" href="#review${be.kind === 'demo' ? '?demo=1' : ''}">${icon('chevronLeft', 15)}가게 목록</a>
  <section class="panel reveal in rv-top">
    <h2 class="rv-name">${esc(name)}</h2>
    <label class="field-wrap"><span class="lbl">방문일</span><input type="date" id="rv-date" value="${esc(date)}"></label>
    <p class="rv-path">${icon('folder', 15)}<span id="rv-path"></span></p>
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
  </section>
  <section class="block rv-block">
    <details class="rv-info" id="rv-info"><summary class="sheet-sub">${icon('pen', 16)}글 재료 미리 보기 (info.md)</summary>
      <p class="muted small">/post가 글 초안을 쓸 때 읽는 정리본이에요. 메모를 고치면 바로 바뀌어요.</p>
      <pre class="preview rv-info-md" id="rv-info-md"></pre>
      <button type="button" class="link-btn" id="rv-info-copy">${icon('copy', 15)}복사</button>
    </details>
  </section>`;

  const $ = (s) => box.querySelector(s);
  const memo = () => v.manifest?.memo || {};
  MEMO_FIELDS.forEach(([id]) => { $(`[name="${id}"]`).value = memo()[id] || ''; });
  const files = () => (v.manifest?.files || []).filter((f) => !f.trashed);
  const hasAny = () => Boolean(v.folder || v.manifest?.updated);

  const drawInfo = () => {
    if (!$('#rv-info').open) return;
    $('#rv-info-md').textContent = infoMd({ ...(v.manifest || {}), date, campaign: v.manifest?.campaign || campaignOf(c), memo: { ...memo(), ...memoNow() } });
  };
  const drawTop = () => {
    drawInfo();
    $('#rv-path').textContent = be.where(v, date, name);
    const miss = hasAny() ? v.missing : ['사진', ...MEMO_FIELDS.filter((f) => f[3]).map((f) => f[1])];
    const folder = be.folder(v);
    $('#rv-ready').innerHTML = miss.length
      ? `<p class="plan-k">글 쓰기 전에 남은 것</p><div class="kw-row">${miss.map((m) => `<span class="kw">${esc(m)}</span>`).join('')}</div>`
      : !folder
        ? `<div class="ok-line">${icon('check', 16)}글 쓸 준비가 끝났어요. PC가 내려받으면 /post 명령이 여기에 나와요.</div>`
        : `<div class="ok-line">${icon('check', 16)}글 쓸 준비가 끝났어요. PC에서 Claude에게 아래 명령을 보내세요.</div>
         <button type="button" class="link-btn primary" id="rv-cmd">${icon('copy', 15)}/post review/${esc(folder)}</button>`;
    $('#rv-cmd')?.addEventListener('click', async () => {
      await copyText(`/post review/${folder}`);
      $('#rv-cmd').lastChild.textContent = ' 복사했어요';
    });
  };
  const drawFiles = () => { flush(); $('#rv-files').innerHTML = files().map((f, i) => fileCard(be, v, f, i, files().length)).join(''); };
  const apply = (next) => { v = next; if (v.manifest?.date) date = v.manifest.date; drawTop(); };

  // One save at a time, in order; each carries the date as it was when asked.
  let chain = Promise.resolve();
  // strict: let the caller see a failure (an upload must not vanish from the queue silently).
  const save = (json, { redraw = false, strict = false } = {}) => {
    const asked = date;
    chain = chain.then(async () => {
      $('#rv-saved').textContent = '저장 중';
      try {
        const next = await be.save(key, { date: asked, campaign: campaignOf(c), ...json });
        apply(next);
        if ($('#rv-date').value && $('#rv-date').value !== next.manifest.date) date = $('#rv-date').value;
        if (redraw) drawFiles();
        $('#rv-saved').textContent = '저장됨';
      } catch (e) {
        $('#rv-saved').textContent = e instanceof PinError ? 'PIN을 다시 넣어 주세요' : e.message;
        if (strict) throw e;
      }
    });
    const mine = chain;
    chain = chain.catch(() => {});
    return mine;
  };

  // ---- memo: save while typing (debounced) and on leaving a field
  const timers = new Map(); // id -> [timeout, fn]
  const later = (id, fn) => {
    clearTimeout(timers.get(id)?.[0]);
    timers.set(id, [setTimeout(() => { timers.delete(id); fn(); }, 900), fn]);
  };
  // Run what is still waiting now: before a redraw replaces the inputs, and when leaving the page.
  function flush() {
    for (const [id, [t, fn]] of timers) { clearTimeout(t); timers.delete(id); fn(); }
  }
  window.addEventListener('hashchange', flush, { once: true });
  window.addEventListener('pagehide', flush, { once: true });
  const memoNow = () => Object.fromEntries(MEMO_FIELDS.map(([id]) => [id, $(`[name="${id}"]`).value]));
  $('#rv-memo').addEventListener('input', () => { drawInfo(); later('memo', () => save({ memo: memoNow() })); });
  $('#rv-info').addEventListener('toggle', drawInfo);
  $('#rv-info-copy').addEventListener('click', async (e) => { drawInfo(); e.currentTarget.lastChild.textContent = (await copyText($('#rv-info-md').textContent)) ? ' 복사했어요' : ' 복사하지 못했어요'; });
  $('#rv-memo').addEventListener('change', () => { clearTimeout(timers.get('memo')?.[0]); timers.delete('memo'); save({ memo: memoNow() }); });

  $('#rv-date').addEventListener('change', (e) => {
    if (!e.target.value) return;
    date = e.target.value;
    if (hasAny()) save({}, { redraw: true }); else drawTop();
  });

  // ---- files: caption, tag, cover, order, trash
  const fileOf = (el) => files().find((f) => be.id(f) === el.closest('[data-id]').dataset.id);
  $('#rv-files').addEventListener('input', (e) => {
    const cap = e.target.closest('[data-caption]');
    if (!cap) return;
    const f = fileOf(cap);
    later(`c:${be.id(f)}`, () => save({ files: [be.patch(f, { caption: cap.value })] }));
  });
  $('#rv-files').addEventListener('change', (e) => {
    const tag = e.target.closest('[data-tag]');
    if (tag) save({ files: [be.patch(fileOf(tag), { tag: tag.value })] });
  });
  $('#rv-files').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const f = fileOf(b);
    const ids = files().map(be.id);
    const i = ids.indexOf(be.id(f));
    if (b.dataset.act === 'cover') save({ files: [be.patch(f, { cover: !f.cover })] }, { redraw: true });
    if (b.dataset.act === 'up' || b.dataset.act === 'down') {
      const j = b.dataset.act === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      save({ order: ids }, { redraw: true });
    }
    if (b.dataset.act === 'trash' && confirm('이 파일을 뺄까요?')) save({ trash: be.id(f) }, { redraw: true });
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
    const jobs = picked.map((file) => ({ key, name: file.name, p: 0, file }));
    queue.push(...jobs);
    redrawQueue();
    for (const job of jobs) {
      try {
        const out = await be.upload({ key, date, file: job.file, onProgress: (p) => { job.p = p; redrawQueue(); } });
        if (out.done) { if (box.isConnected) { apply(out.done); drawFiles(); } }
        else {
          // The file is already in the cloud: try hard to record it (a dropped connection is common on phones).
          for (let i = 0; ; i++) {
            try { await save(out, { redraw: true, strict: true }); break; } catch (err) {
              if (err.code === 401 || i >= 4) throw err;
              await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
            }
          }
        }
        queue.splice(queue.indexOf(job), 1);
      } catch (err) {
        job.error = err.code === 401 ? '로그인이 풀렸어요. 다시 로그인해 주세요' : err.message || '올리지 못했어요';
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

function fileCard(be, v, f, i, n) {
  const img = be.src(f, v);
  const vid = be.videoSrc(f, v);
  const placeholder = (t) => `<span class="rv-noimg">${icon(f.kind === 'video' ? 'video' : 'image', 22)}<br>${esc(t)}</span>`;
  const media = vid
    ? `<video src="${esc(vid)}#t=0.5" preload="metadata" muted playsinline controls></video>`
    : img
      ? `<img src="${esc(img)}" alt="${esc(f.caption || f.name)}" loading="lazy" onerror="this.outerHTML='<span class=&quot;rv-noimg&quot;>미리보기 없음</span>'">`
      : placeholder(f.synced ? 'PC로 옮겼어요' : f.name);
  return `<li class="rv-file${f.cover ? ' is-cover' : ''}" data-id="${esc(be.id(f))}">
    <div class="rv-media">${media}<span class="rv-no">${String(i + 1).padStart(2, '0')}</span>${f.cover ? `<span class="rv-cover">${icon('star', 12)}대표</span>` : ''}${f.synced ? `<span class="rv-synced">${icon('check', 12)}PC</span>` : ''}</div>
    <div class="rv-meta">
      <select class="field rv-tag" data-tag aria-label="분류"><option value="">분류</option>${TAGS.map(([id, l]) => `<option value="${id}"${f.tag === id ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <input class="field" data-caption value="${esc(f.caption || '')}" maxlength="300" placeholder="${f.kind === 'video' ? '이 영상 메모' : '이 사진 메모 (메뉴 이름, 느낌)'}">
      <div class="rv-acts">
        <button type="button" class="icon-btn${f.cover ? ' on' : ''}" data-act="cover" aria-label="대표 사진">${icon('star', 16)}</button>
        <button type="button" class="icon-btn" data-act="up" aria-label="앞으로"${i === 0 ? ' disabled' : ''}>${icon('up', 16)}</button>
        <button type="button" class="icon-btn" data-act="down" aria-label="뒤로"${i === n - 1 ? ' disabled' : ''}>${icon('down', 16)}</button>
        <button type="button" class="icon-btn" data-act="trash" aria-label="빼기">${icon('trash', 16)}</button>
      </div>
    </div>
  </li>`;
}
