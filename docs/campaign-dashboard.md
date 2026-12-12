# 체험단 현황판 (web/)

정적 사이트(빌드 없음). 주소 https://blog-manager-eeoneyhad.vercel.app (Vercel 프로젝트 `blog-manager-eeoneyhad`).

## 배포

- GitHub 저장소가 Vercel에 연결돼 있다. `main`에 push하면 production, 다른 브랜치는 preview. 루트 `vercel.json`이 `web/`만 내보낸다.
- CLI로 바로 배포: `web/`에서 `vercel deploy --prod --yes`.
- 이 PC는 호스트 이름이 한글이라 Vercel CLI가 `ByteString` 에러를 낸다. CLI를 쓰기 전에 PowerShell에서
  `$env:NODE_OPTIONS = '--require C:/Users/user/Desktop/blog/scripts/vercel-ascii-hostname.cjs'`

## 구조

- `web/index.html` · `styles.css` · `js/` — 홈 / 목록 / 달력 3화면 (해시 라우팅). 지도 화면(`js/views/map.js`)은 구글 지도 API 키가 생길 때까지 메뉴에서 뺐다. 키를 `config.js`에 넣고 `app.js`의 `VIEWS`에 `map`을 다시 추가하면 켜진다.
- `web/data/campaigns.json` — 화면이 읽는 유일한 데이터. 손으로 고치지 않는다.
- `web/config.js` — 구글 지도 API 키 (공개 키, Google Cloud 콘솔에서 웹사이트·API 제한). 쓰는 API: Maps JavaScript, Geocoding
- `scripts/campaigns/collect-*.js` — 체험단 사이트(로그인 상태)에서 신청 내역을 읽는 브라우저 스크립트
- `analysis/campaigns/<site>-raw.json` — 수집 원본
- `scripts/campaigns/build-data.mjs` — 원본 → `web/data/campaigns.json`

## 동기화 (사이트 → 현황판)

체험단 사이트는 로그인이 필요해 Vercel 서버가 직접 읽을 수 없다. 로그인된 Chrome에서 읽어 와 저장소에 반영하고, push하면 Vercel이 다시 배포한다.

1. Chrome(`claude-in-chrome`)에서 각 사이트 `나의 캠페인` 페이지를 열고 `collect-<site>.js`를 실행한다. (예약 작업 `체험단 신청`이 매일 수행)
2. 결과를 `analysis/campaigns/<site>-raw.json`에 저장한다 (형식: `fields` + `rows`, `collected` 날짜).
3. `node scripts/campaigns/build-data.mjs`
4. `web/`에서 Vercel CLI로 배포 (`vercel deploy --prod --yes`). GitHub에는 올리지 않는다.

## 새 체험단 사이트 추가

1. `build-data.mjs`의 `SITES`에 한 줄 추가 (id, 이름, 약칭, 내 캠페인 주소, 캠페인 주소 규칙).
2. `collect-<id>.js` 작성 (같은 필드: id, status, title, offer, apply, review, result, addr, announce).
3. `styles.css`에 `--site-<id>` 색과 `.site-<id>` 배지 색 추가.

## 상태(phase) 규칙

| phase | 조건 | 기준일(D-day) |
|---|---|---|
| 가야 할 곳 | 선정됨 | 리뷰 마감 |
| 모집중 | 신청함, 오늘 ≤ 신청 마감 | 발표 |
| 발표 대기 | 신청 마감 < 오늘 ≤ 발표 | 발표 |
| 발표 지남 | 발표일이 지났는데 선정 목록에 없음 | — |
| 리뷰 완료 | 등록·종료 | — |

강남맛집 상세 페이지에 발표일이 따로 없으면 `리뷰 등록 시작 전날`로 계산한다.
