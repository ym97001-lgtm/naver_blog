// Campaign platforms the owner can join. Names follow the platform filter on 체험모아
// (cheheum.com, 2026-12-12, which lists 86 platforms and shows 70 in its filter). `id` marks the
// ones this dashboard already collects from (scripts/campaigns/collect-<id>.js).
export const PLATFORM_SOURCE = { name: '체험모아', url: 'https://www.cheheum.com/', date: '2026-12-12' };

const CONNECTED = { 강남맛집: 'gangnam', 리뷰플레이스: 'reviewplace', 리뷰노트: 'reviewnote' };

const NAMES = `가보자체험단 강남맛집 구구다스 놀러와체험단 데일리뷰 디노단 디너의여왕 똑똑리워드 레뷰 리뷰노트
리뷰플레이스 리뷰원정대 리뷰진 리뷰천국 여기앤다있어 코리아체험단 웨이워즈 이놀자데뷰 소녀체험단 리뷰통
리얼리뷰 링블 링크튜브 마녀체험단 메타체험단 모두모여체험단 모두의체험단 모블 미블 뷰티의여왕
블덱스 블로그랩 블로그주민센터 서울오빠 쉘위 시원뷰 스토리앤미디어 슈퍼멤버스 스타일씨 아싸뷰
어디야 오마이블로그 오픈리뷰 요깃지 원블 위리뷰 위유체험단 인링크 잠자리체험단 체리뷰
체리쿡 체블 체허미 체험인 체험단닷컴 체험뷰 키플랫 클라우드리뷰 택배의여왕 투잡커넥트
티블 파블로체험단 파인앳플 페이지커넥트 포블로그 포포몬 플레이뷰 피클리 후기업 후키`.split(/\s+/);

/** Search link instead of a guessed homepage: a wrong address is worse than one more tap. */
export const PLATFORMS = NAMES.map((name) => ({
  name,
  id: CONNECTED[name] || null,
  url: `https://www.google.com/search?q=${encodeURIComponent(`${name} 체험단`)}`,
})).sort((a, b) => Number(Boolean(b.id)) - Number(Boolean(a.id)) || a.name.localeCompare(b.name, 'ko'));
