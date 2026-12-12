# 시스템 7: 계정, 웹 업로드, 체험단 연동

상태: 절약·마이 탭 동작. 기기 연결 동기화 구현 (2026-12-13). 웹 업로드·네이버 로그인·기록 동기화는 구현 완료 (2026-12-13 승인), 네이버 앱 등록 후 켜짐. 체험단 사이트 연동은 설계안.

## 사용자 지시 (2026-12-12)

- 다녀온 업체별로 사진·동영상을 **현황판 웹사이트에 바로** 올려 저장한다. 서버 창 주소 복사, PC와 같은 Wi-Fi 연결 같은 절차는 없앤다.
- `대시보드` 탭: 체험단 활동으로 아낀 금액. 음식, 문화생활, 뷰티 등 유형별, 전체, 이번 달, 기간 검색.
- `마이페이지` 탭: 계정 관리, 네이버 로그인으로 블로그와 연결, 체험단 사이트 전체 목록과 연동 상태, `연동하기` → 사이트 로그인 → 정보 수집 → 내 페이지 갱신.

## 현재 구현 (2026-12-12)

- **절약 탭 (`#savings`, `web/js/views/savings.js`):** 선정된 체험의 금액 합계. 기간 `이번 달 / 지난 달 / 올해 / 전체 / 기간 선택`, 유형 `음식 / 문화생활 / 뷰티 / 기타`(카테고리 → 유형 표는 `model.js`의 `KIND_OF`). 다녀온 곳과 다녀올 곳을 나눠 보여주고, 유형별 막대, 최근 12개월 막대, 체험별 금액 목록. 금액은 체험권 문구의 `N만원`/`N원`을 읽고, 없으면 목록에서 직접 넣는다 (기록 `value`). 날짜는 방문일, 없으면 리뷰 시작일.
- **마이 탭 (`#my`, `web/js/views/my.js`):** 블로거 이름, 블로그, 네이버 로그인 자리(연결 전), 연동된 체험단 3곳(신청·선정·리뷰 완료 수, 내 캠페인 바로가기), 체험단 사이트 70곳 목록(`web/js/platforms.js`, 체험모아 기준)과 `연동하기`(이 기기의 요청 목록, 설정 `want`. `요청 목록 복사`로 PC의 Claude에게 전달). 도구(원고 점검, 예약 문자, 백업)는 마이 탭에서 들어간다.
- 사용자가 말한 "체험로그"라는 사이트는 검색에서 찾지 못해, 플랫폼을 가장 많이 모은 **체험모아**(cheheum.com, 86곳 표방, 필터에 70곳)를 출처로 썼다.

## 웹 업로드 + 네이버 로그인 (구현 2026-12-13, 네이버 앱 등록 대기)

```
휴대폰(어디서든) ─ 네이버 로그인 ─▶ 현황판(Vercel, web/api/)
   │                                 ├─ auth/naver, auth/callback   네이버 OAuth. 처음 로그인한 아이디가 주인(state/owner.json)
   │                                 ├─ auth/me                      로그인 상태 (GET), 로그아웃 (POST)
   │  사진·동영상 직접 업로드 ───────▶ ├─ upload                       로그인 확인 후 업로드 허가 (inbox/<키>/files|thumbs/ 만)
   │                                 ├─ review?key=, reviews         가게별 메모·사진 메모 JSON, 1시간짜리 보기 링크
   │                                 ├─ records                      방문일·메모 등 기록과 설정 (기기 사이 동기화)
   │                                 └─ Vercel Blob (private 스토어 gongttuni-contents)
PC: scripts/review/sync.mjs ─▶ inbox/<키>/files/ 원본을 blog/review/<날짜>_<가게명>/contents/ 로 내려받고
    review.json·info.md·memo.md 갱신, 받은 원본은 클라우드에서 지움 (미리보기 thumbs/와 review.json은 남김)
```

- **저장소: Vercel Blob, private.** 파일 주소만으로는 못 열고, 로그인한 나에게만 1시간짜리 서명 링크를 준다. Hobby는 저장 1GB, 내려받기 월 10GB 무료이고 넘으면 과금 대신 30일 차단된다. 업로드는 브라우저에서 Blob으로 바로 가서 함수 4.5MB 제한이 없다 (50MB 넘는 파일은 나눠 올림). PC가 내려받은 뒤 원본을 지우므로 1GB를 넘기 어렵다.
- **브라우저 업로드 코드:** 현황판은 빌드가 없어 `@vercel/blob/client`의 `upload`를 `web/vendor/blob-client.js`로 한 번 묶어 둔다 (생성 파일. 패키지를 올리면 `npx esbuild@0.24.2`로 다시 묶는다: 입력 `export { upload } from '@vercel/blob/client';`, `--bundle --format=esm --platform=browser --minify`).
- **패키지:** `web/package.json`에 `@vercel/blob` 2.9.0. Vercel 배포 때 자동 설치된다. `node_modules/`, `.env*.local`은 git 제외.
- **로그인:** 네이버 앱을 `개발 중` 상태로 둬 등록한 아이디만 로그인된다. 그중 **처음 로그인한 아이디가 주인**이 되고(`state/owner.json`), 다른 아이디는 거절한다. 주인을 바꾸려면 Blob에서 `state/owner.json`을 지운다. 세션은 서명된 쿠키 `gs` (HttpOnly, Secure, SameSite=Lax, 30일, HMAC `SESSION_SECRET`). 쓰기 요청은 Origin이 현황판 주소가 아니면 거절. 비밀번호는 네이버 화면에서만 입력한다.
- **환경변수 (Vercel Production):** `BLOB_READ_WRITE_TOKEN`(스토어 연결로 자동), `SESSION_SECRET`(설정됨), `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`(앱 등록 후). 로컬 `web/.env.local`에는 Blob 토큰과 세션 비밀값이 있고 PC 동기화가 읽는다.
- **동시 저장:** 휴대폰, 다른 탭, PC 동기화가 같은 `review.json`을 고칠 수 있어, 쓰기는 읽은 판(ETag)이 그대로일 때만 들어가고 아니면 다시 읽어 합친다 (`mutate`). 기록(`records`)은 기기별 마지막 수정 시각이 더 새 것이 이긴다.
- **콘텐츠 탭:** 로그인돼 있으면 클라우드, 아니면 PC 서버에서 연 화면이면 PC 서버, 둘 다 아니면 로그인 안내 (`web/js/review-backends.js`). 업로드할 때 브라우저가 640px 미리보기 JPEG도 만들어 올려, 원본이 PC로 옮겨진 뒤에도 화면에 사진이 보인다. 동영상은 PC로 옮겨지면 `PC` 표시만 남는다.
- **PC 동기화:** `review-server.cmd`가 켜져 있으면 3분마다, 아니면 `node scripts/review/sync.mjs`를 직접 실행. 캠페인 정보가 로컬 데이터에 없어도 클라우드에 저장해 둔 요약으로 폴더를 만든다. 웹에서 뺀 파일은 PC의 `trash/`로 옮긴다.
- **사용자가 할 일 (한 번):** 네이버 개발자센터(developers.naver.com) → Application → 애플리케이션 등록. 사용 API `네이버 로그인`, 제공 정보 `별명`만, 환경 `PC 웹`, 서비스 URL `https://blog-manager-eeoneyhad.vercel.app`, Callback URL `https://blog-manager-eeoneyhad.vercel.app/api/auth/callback`. 발급된 Client ID와 Client Secret을 Vercel 프로젝트 Settings → Environment Variables에 `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`(Production)으로 넣거나 Claude에게 맡긴다. 넣은 뒤 재배포해야 켜진다.

## 기기 연결 (2026-12-13, 네이버 로그인 전 동기화)

네이버 앱 등록 전에도 폰과 PC 기록(방문 일정, 메모, 포스팅 링크, 설정)과 콘텐츠 업로드를 맞추기 위한 방식.

- **연결 코드:** 마이 탭 `기기 연결`에서 처음 한 번 `새로 만들기`를 누르면 24자 코드(`XXXX-XXXX-...`, 헷갈리는 글자 뺌)가 생긴다. 서버(`web/api/sync.js`, `web/api/_lib/device.js`)는 코드의 해시만 Blob `sync/space.json`에 둔다. 다른 기기는 코드를 입력하거나 `#my?link=코드` 주소를 열어 합류한다. 연결된 기기는 HttpOnly 쿠키 `gk`(1년)로 기록과 업로드 API를 쓴다.
- **한 공간만:** 공간은 하나이고 먼저 만든 사람이 갖는다. 만든 뒤에는 `새로 만들기` 버튼이 사라진다. **실제 사이트에 올린 직후 사용자가 바로 만든다.** 코드가 새면 `코드 바꾸기`(연결된 기기에서)로 바꾸고, 그러면 다른 기기는 모두 끊긴다. 코드를 잃어버리면 Vercel Blob에서 `sync/space.json`을 지우고 다시 만든다.
- 네이버 로그인이 켜지면 둘 다 쓸 수 있다 (`requireUser`가 세션 또는 기기 연결을 받음). 연결 해제는 `이 기기 연결 끊기`, `POST /api/auth/me`는 두 쿠키를 모두 지운다.
- `/api/sync`는 이 기기 연결에 쓴다. 아래 설계의 북마클릿은 다른 경로를 쓴다.

## 절약 계산 (2026-12-13)

- **실제로 아낀 금액:** 다녀온 곳(`다녀왔어요` 또는 포스팅 완료)만, 체험권 금액 − 내가 더 낸 돈(`extra`, 0 아래로 안 내려감). 유형별·월별 막대도 이것만 센다.
- **예상 절약:** 아직 안 간 곳의 체험권 합. 따로 보여주고 실제 합계에 넣지 않는다.
- **금액 미입력:** 체험권 문구에 금액이 없는 곳은 목록 맨 위에 표시하고 개수를 경고한다. 금액·더 낸 돈은 숫자 입력칸(1원~1천만원).

## 설계: 체험단 사이트 연동

체험단 사이트에는 로그인 연동 API(OAuth)가 없다. 비밀번호를 서버에 저장해 대신 로그인하는 방식은 쓰지 않는다 (CLAUDE.md "비밀번호를 받지 않는다").

1. **연동하기 = 수집기 추가.** 마이 탭에서 연동하기를 누르면 `want` 목록에 오른다. Claude는 다음 작업 때 그 사이트의 `scripts/campaigns/collect-<site>.js`(로그인된 Chrome에서 `나의 캠페인` 표를 읽는 스크립트)와 `build-data.mjs`의 사이트 항목을 만든다. 로그인은 사용자가 Chrome에서 한 번 한다(네이버 간편 로그인이면 Claude가 버튼만 누른다).
2. **갱신:** 예약 작업 `체험단 신청`이 매일 연동된 사이트를 돌며 수집하고 Vercel에 배포한다 (지금과 같음).
3. **(선택) 휴대폰에서 바로 갱신:** 웹 업로드 단계가 끝나 로그인이 생기면, 사이트의 `나의 캠페인` 화면에서 누르는 북마클릿 `현황판으로 보내기`가 표를 읽어 새 경로(예: `/api/import`, `/api/sync`는 기기 연결이 씀)로 보낸다. 사용자가 이미 로그인한 화면을 그대로 읽으므로 비밀번호가 오가지 않는다.
4. `want` 목록은 지금 브라우저 설정에만 있다. 로그인 단계 뒤에는 서버에 저장해 Claude가 바로 읽게 한다.

## 남은 일

1. 사용자: 네이버 앱 등록 → `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` 넣기 → 재배포.
2. 체험단 사이트 연동 (위 설계), 북마클릿, `want` 목록 서버 저장.
