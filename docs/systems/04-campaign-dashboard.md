# 시스템 4: 체험단 현황판 (웹)

세 체험단 사이트의 신청·선정 현황을 한 화면(홈 / 목록 / 달력)에서 보는 정적 웹사이트.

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
