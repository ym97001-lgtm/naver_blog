// Ready-made text and files that save typing: booking message, disclosure line, hashtags,
// the info.md the /post pipeline reads, and calendar (.ics) files.
import { CATEGORY_LABEL } from './icons.js';
import { fmtTime, weekday } from './model.js';
import { getSettings } from './store.js';

export const SITE_NAME = { gangnam: '강남맛집', reviewplace: '리뷰플레이스', reviewnote: '리뷰노트' };

const md = (iso) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일(${weekday(iso)})`;
};

export function bookingMessage(c) {
  const { name, party } = getSettings();
  const when = c.rec.visit ? `${md(c.rec.visit)}${c.rec.time ? ` ${fmtTime(c.rec.time)}` : ''}에` : '방문 가능한 날짜에';
  return [
    `안녕하세요. ${SITE_NAME[c.site]} 체험단에 선정된 블로거 ${name}입니다.`,
    `${when} ${party}명 방문 예약 가능할까요?`,
    '어려우시면 가능한 시간을 알려주세요. 맞춰서 방문하겠습니다. 감사합니다.',
  ].join('\n');
}

export function disclosure(siteId) {
  return `본 포스팅은 ${SITE_NAME[siteId]} 체험단을 통해 업체로부터 서비스를 무상으로 제공받아 작성한 솔직한 후기입니다.`;
}

export function hashtags(c) {
  const region = (c.region || '').replace(/\s+/g, '');
  const tags = [
    ...(c.info?.titleKeywords || []),
    ...(c.info?.keywords || []),
    region && `${region}맛집`,
    c.name.replace(/\s+/g, ''),
    '체험단',
  ].filter(Boolean);
  return [...new Set(tags)].slice(0, 10).map((t) => `#${t}`).join(' ');
}

/** Review checklist items that apply to this campaign: [id, label]. */
export function checkItems(c) {
  const m = c.info?.mission || {};
  const kw = (c.info?.titleKeywords || []).length + (c.info?.keywords || []).length;
  return [
    ['photos', m.photos ? `사진 ${m.photos}장 이상` : '사진 충분히'],
    ...(m.video ? [['video', '동영상 1개 이상']] : []),
    ...(m.map ? [['map', '지도 넣기']] : []),
    ...(kw ? [['keywords', '키워드 넣기']] : []),
    ['chars', m.chars ? `${m.chars.toLocaleString()}자 이상` : '글자 수 확인'],
    ['disclosure', '공정위 문구 넣기'],
  ];
}

export function missionLines(c) {
  const m = c.info?.mission;
  if (!m) return [];
  return [
    m.photos && `사진 ${m.photos}장 이상`,
    m.video && '동영상 1개 이상',
    m.map && '지도 넣기',
    m.chars && `${m.chars.toLocaleString()}자 이상`,
  ].filter(Boolean);
}

/** Folder name the /post skill expects: inbox/<YYYY-MM-DD>_맛집_<가게명>. */
export const inboxFolder = (c) => `${c.rec.visit || 'YYYY-MM-DD'}_맛집_${c.name.replace(/[\\/:*?"<>|\s]+/g, '')}`;

/** info.md in docs/info-template-food.md format, with what the dashboard already knows. */
export function infoMd(c) {
  const kw = [...(c.info?.titleKeywords || []), ...(c.info?.keywords || [])];
  return `# 가게명: ${c.name}
- 카테고리: 맛집
- 종류: ${CATEGORY_LABEL[c.category] || ''}
- 위치: ${c.address || ''}
- 방문일: ${c.rec.visit || ''}
- 방문 시각: ${c.rec.time || ''}

## 먹은 메뉴와 가격 (필수)
-

## 한줄평 (필수)


## 별점 (필수, 5점 만점)


## 아쉬운 점 (필수, 1개 이상)


## 선택
- 동행:
- 예약:
- 꿀팁:
- 체험단: ${SITE_NAME[c.site]} (체험권: ${c.offer}, 리뷰 마감: ${c.reviewEnd || ''})
- 필수 키워드: ${kw.join(', ')}
- 미션: ${missionLines(c).join(', ')}
- 공정위 문구: ${disclosure(c.site)}
`;
}

// ---------- calendar ----------
const icsText = (s) => String(s || '').replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
const stamp = (iso, time) => `${iso.replace(/-/g, '')}${time ? `T${time.replace(':', '')}00` : ''}`;

function plusMinutes(iso, time, add) {
  const d = new Date(`${iso}T${time}:00`);
  d.setMinutes(d.getMinutes() + add);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
}

function nextDay(iso) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + 1);
  // Local getters: toISOString() is UTC and would land on the same day in KST.
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

function vevent(c) {
  const { visit, time } = c.rec;
  const when = time
    ? `DTSTART;TZID=Asia/Seoul:${stamp(visit, time)}\r\nDTEND;TZID=Asia/Seoul:${plusMinutes(visit, time, 90)}`
    : `DTSTART;VALUE=DATE:${stamp(visit)}\r\nDTEND;VALUE=DATE:${nextDay(visit)}`;
  const desc = [`체험권: ${c.offer}`, ...(c.info?.visitRules || []), `리뷰 마감: ${c.reviewEnd}`, c.url].join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:${c.key}@gongttuni-dashboard`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    when,
    `SUMMARY:${icsText(`체험 방문: ${c.name}`)}`,
    `LOCATION:${icsText(c.address)}`,
    `DESCRIPTION:${icsText(desc)}`,
    'END:VEVENT',
  ].join('\r\n');
}

export function ics(list) {
  const events = list.filter((c) => c.rec.visit).map(vevent);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gongttuni//dashboard//KO', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
}

// ---------- browser helpers ----------
export function download(name, content, type) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // Older browsers or non-secure origins: fall back to a hidden textarea.
    const ta = Object.assign(document.createElement('textarea'), { value });
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
