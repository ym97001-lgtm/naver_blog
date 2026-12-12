// Turns a campaign detail page (as plain text lines) into the facts a reviewer needs on the day:
// when the shop takes visitors, how to book, the review mission, and the keywords.
// Shared by collect-details.mjs (public pages) and the Reviewnote browser collector.

const clean = (s) => s.replace(/\s+/g, ' ').trim();

export function htmlToLines(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|dt|dd|tr|h\d|span)>/gi, '\n')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split('\n')
    .map(clean)
    .filter((l) => l && l !== '-->' && l !== '-');
}

// Lines between a header line and the first following line that is any of the stop headers.
function section(lines, header, stops) {
  const i = lines.findIndex((l) => l === header);
  if (i < 0) return [];
  const out = [];
  for (const l of lines.slice(i + 1)) {
    if (stops.includes(l)) break;
    out.push(l);
  }
  return out;
}

const VISIT = /방문|예약|주말|평일|[월화수목금토일]요일|[월화수목금토일]\s*[~-]\s*[월화수목금토일]|\d\s*시|\d{1,2}:\d{2}|휴무|브레이크|라스트\s*오더|주차|웨이팅|포장|테이크아웃|노키즈|애견|반려/;
const HOURS = /영업\s*시간|운영\s*시간|휴무|정기\s*휴일|브레이크|라스트\s*오더/;
// Boilerplate every campaign repeats; it adds nothing per shop.
const BOILER = /클립|스마트블럭|인스타|구글리뷰|옵션사항|직접 매장에 예약하여|대리 체험|타 쿠폰|타쿠폰|초과\s*비용|거짓으로|매너|페널티|패널티|6개월|홍보 목적|공정위|식품위생법|1:1 문의|환불|약관|선정 확률|선정확률/;

// "방문 가능 일정 :" followed by "월~금 2시~6시" reads as one fact.
function joinLabels(lines) {
  const out = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    if (prev && /[:：]$/.test(prev)) out[out.length - 1] = `${prev} ${l}`;
    else out.push(l);
  }
  return out;
}

function pickVisit(lines) {
  const seen = new Set();
  return joinLabels(lines.map((l) => l.replace(/^[★※*•·\-\d.)\s]+/, '').trim()))
    .filter((l) => !/^[^\d]{0,8}안내$/.test(l) && !/[:：]$/.test(l))
    .filter((l) => l.length >= 4 && l.length <= 90 && VISIT.test(l) && !BOILER.test(l))
    .filter((l) => (seen.has(l) ? false : (seen.add(l), true)))
    .slice(0, 8);
}

function mission(text) {
  const num = (re) => {
    const m = text.match(re);
    return m ? Number(m[1].replace(/,/g, '')) : null;
  };
  const chars = [...text.matchAll(/([\d,]{3,6})\s*자\s*이상/g)].map((m) => Number(m[1].replace(/,/g, '')));
  const photos = [...text.matchAll(/(\d{1,2})\s*장\s*이상/g)].map((m) => Number(m[1]));
  return {
    chars: chars.length ? Math.max(...chars) : null,
    photos: photos.length ? Math.max(...photos) : num(/사진[^\n]{0,12}?(\d{1,2})\s*장/),
    video: /동영상|영상\s*첨부|클립/.test(text),
    map: /지도/.test(text),
    disclosure: /공정위|대가성|협찬/.test(text),
  };
}

const words = (lines) =>
  lines
    .flatMap((l) => l.split(/[,，]/))
    .map(clean)
    .filter((w) => w && w.length >= 2 && w.length <= 20 && !/키워드|^#|제목|본문|추가해|넣어|선택/.test(w));

export function parseGangnam(lines) {
  const stops = ['키워드', '플레이스 URL', '가이드라인', '제공내역', '방문 및 예약', '리뷰 시 주의사항', '강남맛집의 위젯을 달면 선정확률'];
  const kw = section(lines, '키워드', stops);
  const guide = section(lines, '가이드라인', stops);
  const visit = section(lines, '방문 및 예약', stops);
  const caution = section(lines, '리뷰 시 주의사항', stops);
  return build({ keywords: words(kw.filter((l) => !l.startsWith('-'))), guide, visit, caution });
}

export function parseReviewplace(lines) {
  const stops = ['제목키워드', '본문키워드', '방문 및 예약안내', '캠페인 안내', '리뷰어 미션', '캠페인 추가정보', '모집기간'];
  const title = words(section(lines, '제목키워드', stops));
  const body = words(section(lines, '본문키워드', stops));
  const guideRaw = section(lines, '캠페인 안내', stops);
  const missionRaw = section(lines, '리뷰어 미션', stops);
  const extra = section(lines, '캠페인 추가정보', stops);
  return build({ titleKeywords: title, keywords: body, guide: missionRaw, visit: guideRaw, caution: extra });
}

function build({ keywords = [], titleKeywords = [], guide = [], visit = [], caution = [] }) {
  const all = [...guide, ...visit, ...caution];
  const text = all.join('\n');
  return {
    titleKeywords: [...new Set(titleKeywords)].slice(0, 8),
    keywords: [...new Set(keywords)].slice(0, 10),
    visitRules: pickVisit([...guide, ...visit]),
    hours: all.filter((l) => HOURS.test(l) && l.length <= 90).slice(0, 4),
    mission: mission(text),
    guide: guide.filter((l) => l.length >= 8 && l.length <= 160 && !BOILER.test(l)).slice(0, 12),
  };
}
