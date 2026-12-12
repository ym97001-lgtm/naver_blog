# 예약 작업 사본: 체험단 신청 (`gangnam-matzip-daily-apply`)

- 종류: Claude 데스크톱 예약 작업. 표시 이름 `체험단 신청`, 작업 ID `gangnam-matzip-daily-apply` (원본 `~/.claude/scheduled-tasks/gangnam-matzip-daily-apply/SKILL.md`)
- 주기: 매일 10:00
- 복구: 새 PC에서 아래 프롬프트 전체로 같은 작업을 만든다. 원본을 바꾸면 이 사본도 같이 바꾼다.

---


작업 폴더: C:\Users\user\Desktop\blog (네이버 블로그 "공뚜니의 먹짱일기" 운영 자동화). 대화·기록은 한국어.

목표: 가입된 체험단 사이트 세 곳(강남맛집, 리뷰플레이스, 리뷰노트)에서 기준에 맞는 새 캠페인을 신청하고, 선정된 캠페인을 분석해 기록한 뒤, 신청·선정 현황을 체험단 신청현황 사이트(https://blog-manager-eeoneyhad.vercel.app)에 올린다. 사용자가 2026-12-10에 매일 신청을 요청했고, 2026-12-12에 세 사이트 + 현황판 갱신으로 넓혔다.

## 먼저 읽기 (규칙의 원본. 이 프롬프트와 다르면 문서를 따른다)

- C:\Users\user\Desktop\blog\CLAUDE.md
- docs\campaign-sites.md: 사이트 주소, 모든 사이트 공통 규칙(선정 기준), 어필 문단, 사이트별 신청서 답변 기준
- docs\systems\03-campaign-apply.md: 사이트별 신청·취소 조작 방법
- docs\systems\04-campaign-dashboard.md: 현황판 갱신 방법
- docs\campaigns-log.md: 이미 신청·취소·선정된 곳

브라우저: Claude in Chrome(mcp__claude-in-chrome__* 도구, ToolSearch로 한 번에 로드). 비밀번호는 절대 입력하지 않는다. 캡차가 뜨면 그 사이트는 멈추고 보고한다.

## 1. 로그인 확인 (사이트마다)

| 사이트 | 확인 방법 |
|---|---|
| 강남맛집 https://xn--939au0g4vj8sq.net/ | 우측 상단에 "공뚜니" / "로그아웃"이 보임 |
| 리뷰플레이스 https://www.reviewplace.co.kr | 신청 내역 /my/cmp_req.php 가 열림 |
| 리뷰노트 https://www.reviewnote.co.kr | /users/my_campaign 이 열림 |

로그아웃된 사이트는 신청·수집을 건너뛰고 보고에 "OO 로그인 필요"라고 적는다. 나머지 사이트는 계속 진행한다.

## 2. 신청 기준 (요약. 전체는 campaign-sites.md "모든 사이트 공통 규칙")

- Blog 방문형 식당·카페만. 배송형·기자단·릴스·클립·유튜브·미용·헤어·숙박·비음식 제외.
- **술집은 전부 제외** (이자카야·포차·주점·호프·펍·와인바·칵테일바·혼술바). 캠페인 키워드가 OO술집·OO이자카야·OO포차·OO와인바 위주이거나 체험권이 술 중심이면 술집으로 본다.
- 지역: 서울. 비선호 지역(관악·금천·양천(목동)·강동) 제외. 광운대·석계역에서 지하철 40분 초과 / 환승 3회 이상 / 역에서 도보 10분 초과면 제외. 강남구·잠실·종로는 예외로 신청. 애매하면 신청하지 않는다.
- **추가금 제외**: 캠페인 가이드를 먼저 읽고, 2명이 최소 주문(예: 고기 2인분)을 하면 체험권을 넘는 곳, 할인권, 인당 필수 비용, "1인 현장 결제 필수", "최소 3인"은 신청하지 않는다. 가격을 확인 못 한 3만 5천원 이하 고깃집·곱창·차돌집도 제외.
- 1명이 가도 되는 캠페인은 1인 제공 금액이 2만원 이상일 때만.
- 이미 신청했거나 campaigns-log.md에서 취소한 곳은 다시 신청하지 않는다.

## 3. 사이트별 신청

신청서 자유 입력 칸에는 **가게가 묻는 질문의 답 + 아래 어필 문단**을 함께 넣는다. 답을 모르는 질문(특정 메뉴 고르기 등)은 "가이드 확인했습니다. 방문 시 가이드에 맞춰 주문하겠습니다."로 답한다. 인스타·클립·유튜브 업로드 가능 여부를 물으면 "인스타그램은 2027년 1월 이후 업로드 가능"이라고만 쓴다. 블로그 주소·연락처가 비어 있으면 신청하지 말고 보고한다.

### 강남맛집
- 목록: https://xn--939au0g4vj8sq.net/cp/?ca=2005&loca_prt=%EC%84%9C%EC%9A%B8&local_1=%EC%A0%84%EC%B2%B4&local_2=%EC%84%9C%EC%9A%B8 를 끝까지 스크롤해 /cp/?id=숫자 링크를 모은다.
- /cp/?id=<id>의 버튼 `.go_apply.apply_btn`이 "신청내용 수정하기"면 이미 신청한 것이니 건너뛴다(수정 제출하지 않는다).
- "신청하기" → 모달 form#req_form: 입력사항 `req_option`(한 줄 입력이라 질문 답과 어필 문단을 " / "로 이음), "신청 한마디" `req_msg_ck` 켜고 `req_msg`에 어필 문단, 필수 동의 `mb_open` 체크 → 모달의 "신청하기" → 확인창 "신청하기". "신청자 N/M"이 늘면 성공.

### 리뷰플레이스
- 목록: /pr/?ct1=지역&ct2=맛집 (서울). 신청서 /pr/?id=<id>&request=wrq.
- 답변 기준은 campaign-sites.md "리뷰플레이스 신청서 답변 기준"(성별 여성, 출생연도 2000, 숫자를 모르는 질문은 지어내지 않음, 답을 모르는 필수 질문이 있으면 그 캠페인은 건너뜀). 방문 날짜가 하루로 고정된 캠페인은 제외.
- 동의 체크박스 2개 체크 → "리뷰 신청하기".

### 리뷰노트
- 목록: 맛집 카테고리, 서울 (`categoryId=3bba0e4e-27f0-4c0b-bd47-cd4ec2976db4`, `city=서울`). 캠페인 정보는 /api/campaign?id=<id> (일정·주소·키워드).
- 신청서 /applies/new?id=<id>: 신청 한마디 `body`에 질문 답 + 어필 문단, 필수 동의 체크 → 제출.
- 리뷰노트는 **선정 후 취소하면 취소횟수·페널티가 쌓인다.** 기준을 더 엄격하게 보고, 애매하면 신청하지 않는다.

## 4. 선정 결과 분석

- 세 사이트의 선정 목록을 확인한다 (강남맛집 "나의 캠페인 > 선정된 캠페인", 리뷰플레이스 /my/cmp_req.php, 리뷰노트 /users/my_campaign).
- 새로 선정된 곳마다 가이드를 다시 읽고 2절 기준(추가금·술집·1인 금액·이동 거리)에 어긋나는지 확인한다. 어긋나면 **취소하지 말고** 보고 맨 앞에 "확인 필요"로 알린다 (선정 후 취소는 불이익이 있을 수 있어 사용자가 정한다).
- docs\campaigns-log.md "## 선정됨"에 가게명·사이트·체험권·체험/리뷰 기간·결과발표일을 적는다.

## 5. 기록

- docs\campaigns-log.md 맨 아래에 "## YYYY-MM-DD 신규 신청" 섹션을 추가해 사이트별·지역별 가게명을 적는다. 신규가 없으면 "YYYY-MM-DD: 신규 없음" 한 줄.
- 이메일·연락처는 어디에도 쓰지 않는다.

## 6. 체험단 신청현황 사이트 갱신 (수집과 동시에)

1. 로그인된 사이트마다 "나의 캠페인" 페이지에서 scripts\campaigns\collect-<site>.js (gangnam / reviewplace / reviewnote)를 실행하고, 결과를 analysis\campaigns\<site>-raw.json에 저장한다 (형식: fields + rows + collected 날짜. 기존 파일 형식을 그대로 따른다). 결과가 길면 나눠서 읽는다.
2. `node scripts/campaigns/build-data.mjs` → web\data\campaigns.json 생성.
3. Vercel CLI로 바로 배포한다 (GitHub를 거치지 않는다). PowerShell:
   `$env:NODE_OPTIONS = '--require C:/Users/user/Desktop/blog/scripts/vercel-ascii-hostname.cjs'; Set-Location C:\Users\user\Desktop\blog\web; npx vercel deploy --prod --yes`
4. https://blog-manager-eeoneyhad.vercel.app/data/campaigns.json 의 updatedAt이 오늘인지, 선정 수가 맞는지 확인한다.

## 7. GitHub

- **신청·선정·취소 기록과 현황판 데이터는 커밋·push하지 않는다.** GitHub에는 시스템 뼈대(선정 기준, 신청 멘트, 사이트 목록, 절차, 스크립트)만 올린다.
- 이 작업 중에 규칙·절차·스크립트를 바꿨다면, 그 파일과 docs\systems\ 문서만 브랜치에 커밋하고 보고에 "시스템 변경: push 필요"라고 적는다.

## 8. 정리

연 Chrome 탭은 모두 닫는다.

어필 문단(그대로 사용):
<맛집 전문 블로거입니다. 데이트, 여성 모임 위주의 음식점을 소개합니다>
- 인스타그램에 함께 업로드 가능(현재 계정 구축 중, 2027년 1월 이후로 업로드 가능합니다. : gongdduni_daily)
- 해외 방문객 유입을 위한 구글 리뷰 및 네이버 영수증 리뷰 모두 작성 가능
- 소비자들을 저격한 후킹  멘트 작성으로, 대부분의 게시글이 네이버 검색 및 지도 상위권 리뷰에 다수 오름
- 블로그: https://blog.naver.com/eenoeyh

보고: 사이트별 신규 신청 가게 목록과 건너뛴 수, 새로 선정된 곳(기준 위반은 "확인 필요"로 맨 앞), 현황판 갱신 결과, 문제(로그인·캡차·빈 연락처).