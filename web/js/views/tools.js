// 도구: checks a review draft against the campaign mission, keeps booking-message
// settings, exports visits to a calendar, backs up my records, and links blog work.
import { icon } from '../icons.js';
import { esc, sortByUrgency } from '../model.js';
import { secHead } from '../components.js';
import { exportRecs, importRecs, getSettings, saveSettings, setRec } from '../store.js';
import { bookingMessage, disclosure, ics, download, hashtags, checkItems } from '../kit.js';

const BLOG = 'https://blog.naver.com/eenoeyh';
const LINKS = [
  ['pen', '블로그 글쓰기', 'https://blog.naver.com/GoBlogWrite.naver'],
  ['home', '내 블로그', BLOG],
  ['list', '블로그 통계', 'https://admin.blog.naver.com/eenoeyh/stat/today'],
];

/** Counts for the draft: characters, each keyword, and the disclosure line. */
function checkDraft(text, c) {
  const plain = text.replace(/\s+/g, '');
  const kws = [...(c?.info?.titleKeywords || []), ...(c?.info?.keywords || [])];
  const firstLine = text.split('\n')[0] || '';
  return {
    chars: plain.length,
    withSpaces: text.length,
    need: c?.info?.mission?.chars || 0,
    kws: kws.map((w) => ({ w, n: text.split(w).length - 1, inTitle: firstLine.includes(w) })),
    disclosure: /제공\s*받|협찬|체험단|원고료/.test(text),
  };
}

// The view redraws whenever a record changes (a ticked box, a saved visit); keep what I typed.
const keep = { draft: '', draftKey: '', bookKey: '', bookDate: '', bookTime: '' };

/** Everything this campaign's review must have, ticked on the campaign itself. */
function missionPanel(c, text) {
  if (!c) return '';
  const k = esc(c.key);
  const kws = [...(c.info?.titleKeywords || []), ...(c.info?.keywords || [])];
  const m = c.info?.mission || {};
  const checks = c.rec.checks || {};
  const items = checkItems(c);
  return `<div class="mission">
    <p class="plan-k">이 캠페인의 미션</p>
    <ul class="mission-facts">
      <li>${icon('camera', 15)}<span>사진</span><b>${m.photos ? `${m.photos}장 이상` : '정해진 장수 없음'}</b></li>
      <li>${icon('video', 15)}<span>동영상</span><b>${m.video ? '1개 이상' : '없음'}</b></li>
      <li>${icon('map', 15)}<span>지도</span><b>${m.map ? '넣어야 해요' : '없음'}</b></li>
      <li>${icon('pen', 15)}<span>글자 수</span><b>${m.chars ? `${m.chars.toLocaleString()}자 이상` : '정해진 기준 없음'}</b></li>
    </ul>
    ${kws.length ? `<p class="plan-k">필수 키워드</p><div class="kw-row">${kws.map((w) => {
      const n = text ? text.split(w).length - 1 : null;
      return `<span class="kw${n === 0 ? ' kw-miss' : ''}">${esc(w)}${n != null ? ` <b>${n}</b>` : ''}</span>`;
    }).join('')}</div>` : '<p class="muted small">필수 키워드가 적혀 있지 않아요.</p>'}
    <p class="plan-k">해시태그</p>
    <p class="tag-line">${esc(hashtags(c))}</p>
    <p class="plan-k">공정위 문구</p>
    <pre class="preview">${esc(disclosure(c.site))}</pre>
    <div class="tool-row">
      ${kws.length ? `<button type="button" class="link-btn" data-copy="keywords" data-key="${k}">${icon('copy', 15)}키워드</button>` : ''}
      <button type="button" class="link-btn" data-copy="hashtags" data-key="${k}">${icon('tag', 15)}해시태그</button>
      <button type="button" class="link-btn" data-copy="disclosure" data-key="${k}">${icon('copy', 15)}공정위 문구</button>
    </div>
    <p class="plan-k">체크리스트</p>
    <ul class="checklist">${items.map(([id, label]) => `<li><label class="${checks[id] ? 'on' : ''}"><input type="checkbox" data-key="${k}" data-check="${id}"${checks[id] ? ' checked' : ''}><i></i><span>${label}</span></label></li>`).join('')}</ul>
  </div>`;
}

function draftResult(r) {
  const ok = (b) => `<span class="res ${b ? 'good' : 'bad'}">${icon(b ? 'check' : 'alert', 14)}</span>`;
  return `<ul class="draft-res">
    <li>${ok(!r.need || r.chars >= r.need)}<span>글자 수</span><b>${r.chars.toLocaleString()}자${r.need ? ` / ${r.need.toLocaleString()}자` : ''}</b><small>공백 포함 ${r.withSpaces.toLocaleString()}자</small></li>
    <li>${ok(r.disclosure)}<span>공정위 문구</span><b>${r.disclosure ? '들어 있어요' : '없어요'}</b></li>
    ${r.kws.map((k) => `<li>${ok(k.n >= 3)}<span>${esc(k.w)}</span><b>${k.n}회</b><small>${k.inTitle ? '첫 줄(제목)에 있음' : '첫 줄(제목)에 없음'}</small></li>`).join('')}
  </ul>`;
}

export function renderTools(root, data) {
  const mine = sortByUrgency(data.list.filter((c) => c.status === 'selected'));
  const s = getSettings();
  const visits = data.list.filter((c) => c.rec.visit && c.stage !== 'posted');

  root.innerHTML = `
  <header class="page-head reveal"><p class="micro">N°00 Workbench</p><h1 class="page-title"><em>Tools</em><span>도구</span></h1>
    <p class="muted small">글 점검, 예약 문자, 일정 내보내기, 백업을 한곳에서 해요.</p></header>

  <section class="block">${secHead(1, 'Draft check', '원고 점검')}
    <div class="panel reveal">
      <label class="select">${icon('pin', 18)}<span class="sr-only">캠페인</span>
        <select id="draft-c">${mine.map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('') || '<option value="">선정된 캠페인 없음</option>'}</select>${icon('chevronDown', 16, 'select-caret')}</label>
      <div id="draft-mission"></div>
      <label class="plan-k" for="draft">원고 붙여넣기</label>
      <textarea id="draft" class="field draft" rows="8" placeholder="첫 줄에 제목, 그 아래에 본문을 붙여넣으면 바로 점검해요."></textarea>
      <div id="draft-res"></div>
    </div>
  </section>

  <section class="block" id="tools-booking">${secHead(2, 'Booking', '예약 문자')}
    <div class="panel reveal">
      <div class="set-row">
        <label class="field-wrap"><span class="lbl">이름</span><input id="set-name" value="${esc(s.name)}" maxlength="20"></label>
        <label class="field-wrap"><span class="lbl">인원</span><input id="set-party" type="number" min="1" max="19" value="${s.party}"></label>
      </div>
      <label class="select">${icon('pin', 18)}<span class="sr-only">예약할 가게</span>
        <select id="book-c">${mine.filter((c) => c.stage !== 'posted').map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('') || '<option value="">선정된 캠페인 없음</option>'}</select>${icon('chevronDown', 16, 'select-caret')}</label>
      <div class="set-row">
        <label class="field-wrap">${icon('calendar', 16)}<span class="sr-only">방문 날짜</span><input type="date" id="book-date"></label>
        <label class="field-wrap">${icon('clock', 16)}<span class="sr-only">방문 시간</span><input type="time" id="book-time" step="600"></label>
      </div>
      <p class="plan-k">미리 보기 (고쳐 써도 돼요)</p>
      <textarea class="field book-msg" id="booking-preview" rows="4" maxlength="500" aria-label="예약 문자 미리 보기"></textarea>
      <div class="tool-row">
        <button type="button" class="link-btn primary" data-copy-from="booking-preview">${icon('copy', 15)}문자 복사</button>
        <button type="button" class="link-btn" id="book-save">${icon('calendar', 15)}방문 일정으로 저장</button>
        <button type="button" class="link-btn ghost" id="book-open">${icon('phone', 15)}전화·지도 바로가기</button>
      </div>
      <p class="muted small" id="book-msg-note" role="status" hidden></p>
    </div>
  </section>

  <section class="block">${secHead(3, 'Calendar', '일정 내보내기')}
    <div class="panel reveal">
      <p>방문 일정 ${visits.length}건을 휴대폰 캘린더(구글, 애플, 네이버)로 옮겨요.</p>
      <button type="button" class="link-btn primary" id="ics-all"${visits.length ? '' : ' disabled'}>${icon('download', 15)}전체 방문 일정 받기</button>
    </div>
  </section>

  <section class="block">${secHead(4, 'Backup', '백업')}
    <div class="panel reveal">
      <p class="muted small">방문 일정, 체크리스트, 메모, 포스팅 링크는 이 기기에 저장되고, <a class="text-link" href="#my">마이</a>에서 기기 연결이나 네이버 로그인을 하면 다른 기기와 같이 보여요. 백업 파일로도 옮길 수 있어요.</p>
      <div class="tool-row">
        <button type="button" class="link-btn" id="backup">${icon('download', 15)}백업 파일 받기</button>
        <label class="link-btn">${icon('upload', 15)}백업 불러오기<input type="file" id="restore" accept="application/json" hidden></label>
      </div>
      <p class="muted small" id="restore-msg" role="status" hidden></p>
    </div>
  </section>

  <section class="block">${secHead(5, 'Shortcuts', '바로가기')}
    <div class="site-grid reveal">
      ${LINKS.map(([ic, label, href]) => `<a class="site-tile" href="${href}" target="_blank" rel="noopener"><span class="site-mark plain">${icon(ic, 18)}</span><span class="site-text"><b>${label}</b><small>네이버 블로그</small></span>${icon('external', 16)}</a>`).join('')}
      ${data.sites.map((x) => `<a class="site-tile site-${x.id}" href="${esc(x.myPage)}" target="_blank" rel="noopener"><span class="site-mark">${esc(x.short)}</span><span class="site-text"><b>${esc(x.name)}</b><small>내 신청 현황</small></span>${icon('external', 16)}</a>`).join('')}
    </div>
  </section>`;

  const $ = (sel) => root.querySelector(sel);
  const pick = (sel, key) => { if (key && [...$(sel).options].some((o) => o.value === key)) $(sel).value = key; };
  pick('#draft-c', keep.draftKey);
  pick('#book-c', keep.bookKey);
  $('#draft').value = keep.draft;
  const draftC = () => mine.find((x) => x.key === $('#draft-c').value);
  const bookC = () => mine.find((x) => x.key === $('#book-c').value);
  const draw = () => {
    const c = draftC();
    const text = $('#draft').value;
    keep.draft = text;
    keep.draftKey = $('#draft-c').value;
    $('#draft-mission').innerHTML = missionPanel(c, text);
    $('#draft-res').innerHTML = text.trim() ? draftResult(checkDraft(text, c)) : '';
  };
  // Date and time start from the saved visit; typing here only changes the message until saved.
  const fillWhen = () => {
    const c = bookC();
    const same = keep.bookKey === $('#book-c').value;
    $('#book-date').value = same && keep.bookDate ? keep.bookDate : c?.rec.visit || '';
    $('#book-time').value = same && keep.bookTime ? keep.bookTime : c?.rec.time || '';
    if (c) { $('#book-date').min = c.reviewStart || ''; $('#book-date').max = c.reviewEnd || ''; }
  };
  const preview = () => {
    const c = bookC() || { site: 'gangnam', rec: {} };
    keep.bookKey = $('#book-c').value;
    keep.bookDate = $('#book-date').value;
    keep.bookTime = $('#book-time').value;
    $('#booking-preview').value = bookingMessage(c, { visit: keep.bookDate, time: keep.bookTime });
  };
  const note = (m) => { const p = $('#book-msg-note'); p.textContent = m; p.hidden = false; };
  $('#draft').addEventListener('input', draw);
  $('#draft-c').addEventListener('change', draw);
  $('#book-c').addEventListener('change', () => { keep.bookDate = ''; keep.bookTime = ''; keep.bookKey = $('#book-c').value; fillWhen(); preview(); });
  $('#book-date').addEventListener('change', preview);
  $('#book-time').addEventListener('change', preview);
  $('#book-save').addEventListener('click', () => {
    const c = bookC();
    if (!c) return;
    if (!$('#book-date').value) { note('방문 날짜를 먼저 골라 주세요.'); return; }
    const when = { visit: $('#book-date').value, time: $('#book-time').value || '' };
    keep.bookDate = ''; keep.bookTime = '';
    setRec(c.key, when);
  });
  $('#book-open').addEventListener('click', () => {
    const c = bookC();
    if (!c) return;
    const a = document.createElement('a');
    a.dataset.book = c.key;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  $('#set-name').addEventListener('input', (e) => { saveSettings({ name: e.target.value.trim() || '공뚜니' }); preview(); });
  $('#set-party').addEventListener('input', (e) => { const n = Number(e.target.value); if (n > 0 && n < 20) { saveSettings({ party: n }); preview(); } });
  $('#ics-all').addEventListener('click', () => download('visits.ics', ics(visits), 'text/calendar'));
  $('#backup').addEventListener('click', () => download(`my-experience-${new Date().toISOString().slice(0, 10)}.json`, exportRecs(), 'application/json'));
  $('#restore').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    let msg;
    try { msg = `백업에서 ${importRecs(await f.text())}건을 불러왔어요.`; } catch { msg = '백업 파일을 읽지 못했어요.'; }
    const out = document.getElementById('restore-msg'); // the view re-renders after import
    if (out) { out.textContent = msg; out.hidden = false; }
  });
  fillWhen();
  preview();
  draw();
}
