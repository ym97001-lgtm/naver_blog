// What the shop is, read from the campaign page: representative menus (or treatments),
// the deadline that matters now, and shop facts Claude collected (hours, closed days).
import { offerLines, fmtMDW, todayISO } from './model.js';

// Words that name a kind of food or service, found in campaign keywords and offers.
const TYPES = [
  '쌀국수', '반쎄오', '월남쌈', '칼국수', '설렁탕', '곰탕', '국밥', '냉면', '막국수', '만두', '우동', '소바', '라멘', '카레', '덮밥', '텐동', '돈까스', '돈카츠',
  '족발', '보쌈', '삼겹살', '뒷고기', '목살', '갈비', '쪽갈비', '닭갈비', '막창', '곱창', '대창', '한우', '소고기', '양꼬치', '닭발', '치킨', '오리',
  '초밥', '오마카세', '회', '대방어', '방어', '광어', '참치', '장어', '쭈꾸미', '낙지', '오징어', '조개', '해물', '훠궈', '샤브샤브', '마라탕', '떡볶이',
  '파스타', '피자', '스테이크', '버거', '브런치', '타코', '와인', '하이볼', '이자카야', '포차', '전골', '찌개', '한정식', '집밥', '백반', '중식', '코스요리', '딤섬',
  '케이크', '컵케이크', '크로플', '디저트', '베이커리', '빵', '커피', '빙수',
  '횟집', '기사식당', '사우나', '주얼리',
  '네일', '속눈썹', '눈썹', '왁싱', '헤어', '두피', '피부', '마사지', '에스테틱', '필라테스', '요가', '사진', '공방',
];
const NOISE = /(\d+(\s*만)?(\s*\d+\s*천)?\s*원)|상당|체험권|이용권|\(?\d\s*인\s*기준\)?|택\s*\d|\d+\s*(인분|잔|개|인|가지|구|층)|\bS\b|두\s*가지|루프탑|단독\s*룸|[A-Z]세트|대표메뉴\s*한\s*가지|세트메뉴|옵션\s*사항|원하는\s*메뉴|신메뉴|평일런치|점심|저녁|선택|중\b/g;

/** Menu names written in the offer, e.g. "칼국수 or 설렁탕 중 택 2개 + 손만두" → 칼국수, 설렁탕, 손만두. */
function offerItems(offer) {
  return offerLines(offer)
    .flatMap((l) => l.replace(NOISE, ' ').split(/\s+or\s+|\s+OR\s+|[,/()[\]]|\s{2,}|또는/))
    .map((s) => s.replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim())
    .map((s) => s.replace(/\s*중$/, '').replace(/\s*\d+$/, '').trim())
    .filter((s) => s.length >= 2 && s.length <= 14 && !/제외|무한리필|^(음료|디저트|사이드|세트|메뉴|체험|중|or)$/i.test(s) && /[가-힣A-Za-z]/.test(s));
}

/** Up to 4 representative menus (treatments for beauty), and where they came from. */
export function menusOf(c) {
  if (c.shop?.menus?.length) return { items: c.shop.menus.slice(0, 5), from: 'photo' };
  // "회식" is a gathering, not raw fish.
  const text = `${c.name} ${(c.info?.keywords || []).join(' ')} ${(c.info?.titleKeywords || []).join(' ')}`.replace(/회식|회전/g, ' ');
  const fromOffer = offerItems(c.offer);
  const fromWords = TYPES.filter((t) => text.includes(t) && !fromOffer.some((o) => o.includes(t)));
  // A longer word wins over one it contains (쪽갈비 over 갈비).
  const items = [...new Set([...fromOffer, ...fromWords])].filter((t, _, all) => !all.some((o) => o !== t && o.includes(t) && o.length <= 6));
  return { items: items.slice(0, 4), from: 'page' };
}

export const menuLabel = (c) => (c.category === 'beauty' ? '대표 시술' : c.category === 'activity' ? '체험 내용' : '대표 메뉴');

/**
 * The one date to watch now: apply deadline while recruiting, announcement after,
 * review deadline once selected. level: 'hot' (≤3 days), 'soon' (≤7), 'calm'.
 */
export function deadlineOf(c, today = todayISO()) {
  const pick = (label, date) => {
    if (!date) return null;
    const d = Math.round((new Date(date) - new Date(today)) / 86_400_000);
    return { label, date, d, when: fmtMDW(date), level: d <= 3 ? 'hot' : d <= 7 ? 'soon' : 'calm' };
  };
  if (c.phase.id === 'done' || c.stage === 'posted') return null;
  if (c.phase.id === 'review') return pick('리뷰 마감', c.reviewEnd);
  if (c.phase.id === 'waiting') return c.phase.closed ? pick('발표', c.announce) : pick('신청 마감', c.applyEnd);
  return null;
}

export const dText = (d) => (d === 0 ? '오늘' : d > 0 ? `D-${d}` : `D+${-d}`);
