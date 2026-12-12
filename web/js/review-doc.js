// Pure text builders shared by the browser and the PC contents server (scripts/review/server.mjs):
// no DOM, no storage. The server imports this file directly, so keep it dependency-free.
import { CATEGORY_LABEL } from './icons.js';

export const SITE_NAME = { gangnam: '강남맛집', reviewplace: '리뷰플레이스', reviewnote: '리뷰노트' };

export function disclosure(siteId) {
  return `본 포스팅은 ${SITE_NAME[siteId] || ''} 체험단을 통해 업체로부터 서비스를 무상으로 제공받아 작성한 솔직한 후기입니다.`;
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

export const keywordsOf = (c) => [...(c.info?.titleKeywords || []), ...(c.info?.keywords || [])];

/** Photo tags; the order mirrors docs/post-template-food.md (exterior first, food last). */
export const TAGS = [
  ['exterior', '외관'], ['interior', '내부'], ['menuboard', '메뉴판'],
  ['side', '반찬'], ['food', '음식'], ['etc', '기타'],
];
export const TAG_LABEL = Object.fromEntries(TAGS);

/** Memo fields on the contents page. The first four are the ones /post cannot write without. */
export const MEMO_FIELDS = [
  ['menus', '먹은 메뉴와 가격', '메뉴명 가격원\n한 줄에 하나씩', true],
  ['oneLine', '한줄평', '한 문장으로', true],
  ['rating', '별점 (5점 만점)', '예: 4.5', true],
  ['cons', '아쉬운 점', '1개 이상', true],
  ['companion', '동행', '친구, 연인, 혼자'],
  ['wait', '웨이팅·예약', '웨이팅 시간, 예약 방법'],
  ['seat', '좌석·화장실·주차', ''],
  ['tips', '꿀팁', '먹는 순서, 추가 주문 요령'],
  ['recommend', '추천 대상', '데이트, 모임, 부모님'],
  ['free', '자유 메모', '맛, 분위기, 사장님 말씀 등 생각나는 대로'],
];

const has = (v) => String(v || '').trim().length > 0;

/** Visible files in the order they go into the post. */
export const ordered = (m) => (m.files || []).filter((f) => !f.trashed);

/** What still blocks writing the post, as short Korean labels. Empty = ready. */
export function missing(m) {
  const c = m.campaign || {};
  const files = ordered(m);
  const photos = files.filter((f) => f.kind === 'image').length;
  const videos = files.filter((f) => f.kind === 'video').length;
  const need = c.info?.mission?.photos || 1;
  const out = MEMO_FIELDS.filter(([id, , , req]) => req && !has(m.memo?.[id])).map(([, label]) => label);
  if (photos < need) out.push(`사진 ${need - photos}장 더`);
  if (c.info?.mission?.video && videos < 1) out.push('동영상 1개');
  return out;
}

const nn = (i) => String(i + 1).padStart(2, '0');
const lines = (v) => String(v || '').split('\n').map((s) => s.trim()).filter(Boolean);

/** Photo order line for info.md: "01=외관(간판), 03=음식(대표)". */
function photoMemo(m) {
  return ordered(m)
    .map((f, i) => {
      const bits = [f.tag && TAG_LABEL[f.tag], f.caption].filter(Boolean).join(' ');
      return bits || f.cover ? `${nn(i)}=${bits || '사진'}${f.cover ? '(대표)' : ''}` : '';
    })
    .filter(Boolean)
    .join(', ');
}

/** info.md in docs/info-template-food.md format, filled from the campaign and the memo. */
export function infoMd(m) {
  const c = m.campaign || {};
  const memo = m.memo || {};
  const kw = keywordsOf(c);
  const cover = ordered(m).findIndex((f) => f.cover);
  const opt = (label, v) => `- ${label}: ${String(v || '').replace(/\n+/g, ' / ')}`;
  return `# 가게명: ${c.name || ''}
- 카테고리: 맛집
- 종류: ${CATEGORY_LABEL[c.category] || ''}
- 위치: ${c.address || ''}
- 방문일: ${m.date || ''}
- 방문 시각: ${m.time || ''}
- 사진 폴더: contents/ (순서는 review.json, 아래 사진 메모 번호와 같음)

## 먹은 메뉴와 가격 (필수)
${lines(memo.menus).map((l) => `- ${l}`).join('\n') || '-'}

## 한줄평 (필수)
${memo.oneLine || ''}

## 별점 (필수, 5점 만점)
${memo.rating || ''}

## 아쉬운 점 (필수, 1개 이상)
${lines(memo.cons).map((l) => `- ${l}`).join('\n')}

## 선택
${opt('동행', memo.companion)}
${opt('웨이팅·예약', memo.wait)}
${opt('좌석·화장실·주차', memo.seat)}
${opt('꿀팁', memo.tips)}
${opt('추천 대상', memo.recommend)}
${opt('사진 메모', [photoMemo(m), cover >= 0 ? `대표=${nn(cover)}` : ''].filter(Boolean).join(', '))}
- 체험단: ${SITE_NAME[c.site] || ''} (체험권: ${c.offer || ''}, 리뷰 마감: ${c.reviewEnd || ''})
- 필수 키워드: ${kw.join(', ')}
- 미션: ${missionLines(c).join(', ')}
- 공정위 문구: ${c.site ? disclosure(c.site) : ''}

## 자유 메모
${memo.free || ''}
`;
}

/** memo.md: a human-readable sheet of every photo with its tag and caption. */
export function memoMd(m) {
  const rows = ordered(m).map((f, i) =>
    `| ${nn(i)} | ${f.kind === 'video' ? '동영상' : '사진'} | ${f.name} | ${f.tag ? TAG_LABEL[f.tag] : ''}${f.cover ? ' ★대표' : ''} | ${String(f.caption || '').replace(/\|/g, '/')} |`);
  return `# ${m.campaign?.name || ''} 콘텐츠 메모

방문일 ${m.date || ''}. 이 파일은 현황판 콘텐츠 화면이 저장할 때마다 새로 써요. 고칠 땐 웹에서 고치세요.

| 순서 | 종류 | 파일 | 분류 | 메모 |
|---|---|---|---|---|
${rows.join('\n')}

## 자유 메모
${m.memo?.free || ''}
`;
}
