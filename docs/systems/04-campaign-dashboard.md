# 시스템 4: 체험단 현황판 (웹)

세 체험단 사이트의 신청·선정 현황을 한 화면(홈 / 목록 / 달력)에서 보는 정적 웹사이트.

- 주소: https://blog-manager-eeoneyhad.vercel.app
- 코드: `web/` (빌드 없음), 데이터: `web/data/campaigns.json` (손으로 고치지 않음)
- 상세 설계·상태 규칙·사이트 추가 방법: [../campaign-dashboard.md](../campaign-dashboard.md)

## 데이터 갱신 (사이트 → 현황판)

사이트는 로그인이 필요해 서버가 직접 못 읽는다. 로그인된 Chrome에서 읽어 저장소에 넣고 push하면 Vercel이 다시 배포한다.

1. Chrome(`Claude in Chrome`)에서 각 사이트 `나의 캠페인`을 열고 `scripts/campaigns/collect-<site>.js` 실행.
2. 결과를 `analysis/campaigns/<site>-raw.json`에 저장.
3. `node scripts/campaigns/build-data.mjs`
4. 커밋 → `main` push → Vercel 자동 배포 → 사이트에서 `새로고침` 버튼으로 확인.

## 배포

- GitHub `main` push = production, 다른 브랜치 = preview. 루트 `vercel.json`이 `web/`만 내보낸다.
- 이 PC는 호스트 이름이 한글이라 Vercel CLI 전에 PowerShell에서
  `$env:NODE_OPTIONS = '--require C:/Users/user/Desktop/blog/scripts/vercel-ascii-hostname.cjs'`
  새 PC가 영문 호스트 이름이면 필요 없다.
- 현황판 작업은 push·merge·배포를 묻지 않고 진행해도 된다 (2026-12-11 사용자 지시, 현황판 한정).

## 남은 일

- 지도 탭: 구글 지도 API 키가 생기면 `web/config.js`에 넣고 `web/js/app.js`의 `VIEWS`에 `map`을 다시 넣는다.
- 탈락 상태 수집과 매일 자동 갱신 (`docs/handoff-2026-12-11.md`).
