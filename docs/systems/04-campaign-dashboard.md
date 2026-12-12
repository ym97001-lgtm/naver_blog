# 시스템 4: 체험단 현황판 (웹)

세 체험단 사이트의 신청·선정 현황을 한 화면(홈 / 목록 / 달력 / 내 체험)에서 보는 정적 웹사이트.

## 화면 구성 (2026-12-12)

- **검색:** 홈, 목록, 달력, 내 체험 모두에 검색창. 가게 이름, 지역, 체험권, 날짜(`12.19`, `12월 19일`), 상태(`리뷰 완료`)로 찾는다. 홈과 달력은 결과가 드롭다운으로 뜨고, 목록과 내 체험은 아래 카드를 거른다. 목록의 상태와 사이트 필터는 드롭다운(`select`).
- **사진 미리보기:** 마우스를 가게에 올리면 캠페인 사진 3~4장(`data-peek`). 사진 주소는 `scripts/campaigns/collect-photos.js`로 모아 `analysis/campaigns/photos-<site>.json`에 두고 `build-data.mjs`가 `photos`로 넣는다. 이미지는 체험단 사이트 서버에서 바로 불러온다.
- **상세 창:** 가게 이름을 누르면 사진, 체험권, 일정, 주소, 방문일 버튼이 있는 창.
- **방문일과 내 포스팅 링크:** 홈 `가야 할 곳` 카드와 `내 체험` 탭에서 정한다. 서버가 없어서 **이 기기 브라우저(localStorage `my-records-v1`)에 저장**한다. 다른 기기로 옮길 땐 `내 체험`의 `백업`/`불러오기` JSON을 쓴다.
- **내 체험 탭:** 선정된 곳을 `방문일 정하기 → 방문 예정 → 리뷰 쓸 차례 → 리뷰 완료` 단계로 묶는다. 포스팅 링크를 넣으면 리뷰 완료가 된다.
- **디자인:** 은은하게 밝고 따뜻한 톤 (아이보리 바탕, 웜차콜 글씨, 테라코타 포인트 하나). 제목과 숫자는 세리프(`Noto Serif KR`), 본문은 Pretendard. 어두운 톤, 파스텔, 형광색, 초록 계열은 쓰지 않는다. 라이트 모드만.
- **모션:** 화면 진입 때 순서대로 떠오름, 숫자 카운트업, 카드 호버 시 살짝 뜨고 사진 확대, 드롭다운과 미리보기와 상세 창 등장 애니메이션. 동작 줄이기 설정이면 모두 끈다.
- **문구 규칙:** 가운데 점(`·`)으로 이어 붙이지 않는다. 줄바꿈, 아이콘, 목록으로 나눈다. 글씨가 칸을 넘지 않게 말줄임 또는 줄바꿈을 건다.

- 주소: https://blog-manager-eeoneyhad.vercel.app
- 코드: `web/` (빌드 없음), 데이터: `web/data/campaigns.json` (손으로 고치지 않음)
- 상세 설계·상태 규칙·사이트 추가 방법: [../campaign-dashboard.md](../campaign-dashboard.md)

## 데이터 갱신 (사이트 → 현황판)

사이트는 로그인이 필요해 서버가 직접 못 읽는다. 로그인된 Chrome에서 읽어 로컬에 저장하고, **Vercel CLI로 바로 배포한다 (GitHub를 거치지 않는다).** 예약 작업 `체험단 신청`이 매일 수행한다.

1. Chrome(`Claude in Chrome`)에서 각 사이트 `나의 캠페인`을 열고 `scripts/campaigns/collect-<site>.js` 실행.
2. 결과를 `analysis/campaigns/<site>-raw.json`에 저장.
3. `node scripts/campaigns/build-data.mjs`
4. 배포: `$env:NODE_OPTIONS = '--require C:/Users/user/Desktop/blog/scripts/vercel-ascii-hostname.cjs'; Set-Location C:\Users\user\Desktop\blog\web; npx vercel deploy --prod --yes`
5. `/data/campaigns.json`의 `updatedAt`이 오늘인지 확인. 데이터는 커밋하지 않는다.

## 배포

- 데이터 갱신 배포는 Vercel CLI(`web/`에서 `vercel deploy --prod`)로 한다. CLI는 `ym97001-1002` 계정으로 로그인돼 있고 `web/.vercel`이 프로젝트에 연결돼 있다. 새 PC에서는 `npx vercel login` → `web/`에서 `npx vercel link`.
- 이 PC는 호스트 이름이 한글이라 Vercel CLI 전에 PowerShell에서
  `$env:NODE_OPTIONS = '--require C:/Users/user/Desktop/blog/scripts/vercel-ascii-hostname.cjs'`
  새 PC가 영문 호스트 이름이면 필요 없다.
- 현황판 화면 코드(`web/js`, `styles.css` 등)를 바꾸면 시스템 뼈대이므로 GitHub에 올린다. 데이터(`web/data/campaigns.json`)는 올리지 않는다.

## 남은 일

- 지도 탭: 구글 지도 API 키가 생기면 `web/config.js`에 넣고 `web/js/app.js`의 `VIEWS`에 `map`을 다시 넣는다.
- 탈락 상태 수집과 매일 자동 갱신 (`docs/handoff-2026-12-11.md`).
