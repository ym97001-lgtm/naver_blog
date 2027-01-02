# 공뚜니 블로그 자동 포스팅 하네스

> 형식: **상황 → 불러올 스킬/도구 → 산출물**. 절차는 스킬에, 규칙은 docs에, 여기는 트리거만 둔다.
> 전역 규칙(`~/.claude/rules/*.md`)이 함께 로드되지만, 이 프로젝트는 웹앱이 아니라 **블로그 글 생성·업로드 자동화**다. `stack.md`·`code-quality.md`의 Next.js/TDD/Clean Architecture 항목은 적용하지 않는다. 나머지(communication, autonomy, git-security의 시크릿 규칙)는 그대로 따른다.

하네스 설치: 2026-10-27

## 0. 프로젝트 한 줄

네이버 블로그 **공뚜니의 먹짱일기** (`https://blog.naver.com/eenoeyh`, 맛집 카테고리, 모바일 최적화)에 올릴 글을, 사용자가 만든 사진 폴더 + `info.md`에서 사용자 문체 그대로 생성하고 업로드한다.

## 0-0. 작업 전 필독 (2026-12-12 사용자 지시, 모든 세션·예약 작업 공통)

- **blog 폴더 작업은 어느 세션에서 하든, 시작 전에 관련 md를 먼저 읽고 그대로 수행한다.** 최소: 이 파일 → `docs/systems/README.md` → 해당 시스템 문서(`docs/systems/0N-*.md`) → 규칙 원본(체험단이면 `docs/campaign-sites.md`) → `docs/decisions-log.md` 최근 항목.
- **규칙의 원본은 이 저장소의 md뿐이다** (2026-12-17 사용자 지시). 구글 드라이브 등 다른 곳의 사본(예: `지침서-체험단-신청.md`)은 예전 것이라 따르지 않는다.
- **사용자가 알려 준 사항·바뀐 사항은 그 세션에서 바로 md에 적는다** (계정·로그인 방법, 선정 기준, 신청 멘트, 사이트, 절차). 대화에만 남기지 않는다. 다른 세션은 대화를 볼 수 없고 md만 본다.
- **글쓰기 공통 지침 (신청서·댓글·블로그 글 등 사용자 이름으로 나가는 모든 글):** 사용자가 직접 쓴 글을 먼저 찾아 그 형식·말투를 따른다. AI 티가 나는 문구(「」·따옴표 강조, "키워드 OO를 넣겠습니다", "~독자가 많아", 같은 문장 틀 반복, 과장 홍보)를 쓰지 않는다. 사실이 아닌 말은 쓰지 않는다. 사용자가 직접 쓴 글은 덮어쓰지 않는다 (고쳐야 하면 원문을 먼저 저장하고 묻는다).
- 체험단 사이트 로그인 계정 (전부 네이버 간편 로그인, 비밀번호는 사용자만 입력): 강남맛집 = 네이버 아이디 `eenoeyhad`, 리뷰노트 = 네이버 아이디 `ym97001`, 리뷰플레이스 = `docs/campaign-sites.md` 표.

## 0-1. 활동 3분류 (2026-12-10~)

블로그 관련 요청은 아래 셋 중 하나로 분류해 진행한다. 새 활동은 사용자가 알려줄 때 추가한다.

| 분류 | 내용 | 브라우저 |
|---|---|---|
| ① 체험단 신청 | 강남맛집을 비롯한 체험단 신청 사이트에서 신청. 사이트 목록·절차는 `docs/campaign-sites.md` (사이트는 계속 늘어남) | Chrome(`claude-in-chrome`). 신청서 제출·개인정보 입력은 제출 전 사용자 확인 |
| ② 블로그 글 업로드 | 아래 `/post` 흐름 | `ego-browser` (naver.com) |
| ③ 블로그 활성화 | 이웃신청, 댓글·좋아요(공감) 달기 | `ego-browser` (naver.com). 댓글 문구는 올리기 전 사용자 확인 |

## 0-2. 시스템 지침 유지 (2026-12-11~)

컴퓨터가 망가져도 저장소만으로 다시 세울 수 있게, 시스템별 지침을 `docs/systems/`에 둔다 (총괄: `docs/systems/README.md`).
- 시스템의 절차·규칙·주소·셀렉터를 바꾸면 **같은 커밋에** 해당 `docs/systems/0N-*.md`도 고친다. 새 시스템이면 문서를 새로 만들고 README 표에 추가한다.
- **반복 업무는 스킬로 실행한다** (2026-12-12 사용자 지시). md는 규칙의 원본, 스킬(`.claude/skills/`)은 절차·체크리스트·보고 형식. 새 지시를 받으면 원본 md와 해당 스킬을 **같은 커밋에서** 함께 고친다. 스킬이 없는 반복 업무는 스킬로 만들지 사용자에게 묻는다.
- **스킬을 쓰는 중에 사용자가 바꾼 부분(판정·문구·절차·보고 형식)이나 발견한 사이트 변경은 그 세션 안에서 묻지 않고 스킬에 반영한다** (2026-12-12 사용자 지시). 예약 작업은 스킬을 부르기만 하고 절차를 따로 적지 않는다 (절차는 스킬 한 곳).
- 사용자의 새 지시는 `docs/decisions-log.md`에 날짜와 한 줄로 남긴다. 대화 원문은 올리지 않는다 (연락처가 섞임).
- 예약 작업 프롬프트를 바꾸면 `docs/systems/scheduled-tasks/`의 사본도 같이 바꾼다.
- **GitHub에는 시스템 뼈대만 올린다** (2026-12-12 사용자 지시). 선정 기준, 신청 멘트, 수집 사이트, 절차, 스크립트, 예약 작업 프롬프트가 바뀔 때마다 push·merge한다. 어떤 가게를 신청·선정·취소했는지, 체험권·리뷰기간 같은 캠페인 내용과 현황판 데이터는 올리지 않는다.
- 체험단 신청현황 사이트(현황판) 갱신은 GitHub를 거치지 않고 Vercel CLI로 바로 배포한다 (`docs/systems/04-campaign-dashboard.md`).
- 사용자가 업데이트를 요청할 때마다, 시스템 구조가 바뀌었으면 해당 `docs/systems/*.md`를 고치고 GitHub에 push·merge한다 (2026-12-12 사용자 지시).

## 1. 폴더 구조

```
blog/
  CLAUDE.md
  docs/
    style-guide.md          ← 문체·구조 규칙 (분석 결과). /post가 매번 읽음
    post-template-food.md   ← 맛집 글 섹션 템플릿
    info-template-food.md   ← 사용자가 채우는 info.md 양식
    posts.md                ← 발행 기록 (중복 확인용)
    edit-requests.md        ← 사용자가 고쳐 달라고 한 것 (어디를·어떻게·왜). 글쓰기 전에 읽고, 말하지 않아도 계속 적음
    review-requirements.md  ← 체험단 글 조건 검토 (강남맛집 배너·키워드·영상·지도)
    top-blogger-guide.md    ← 상위 노출·인플루언서 글 분석과 적용 규칙
    systems/                ← 시스템별 지침 (복구·운영용). README.md부터
    decisions-log.md        ← 사용자 지시·결정 날짜별 기록
    GLOSSARY.md
    adr/
  review/<YYYY-MM-DD>_<가게명>/       ← 체험단 콘텐츠 (contents/ 사진·동영상, review.json, info.md, memo.md). 휴대폰에서 웹(클라우드) 또는 PC 서버로 올림. git 제외
  inbox/<YYYY-MM-DD>_맛집_<가게명>/   ← 대기 중인 글 (info.md + 01.jpg ...)
  published/                          ← 발행 완료 폴더 (초안·조사 포함 보존)
  analysis/                           ← 블로그 크롤링 원본과 통계
  scripts/analyze/                    ← 블로그 수집·통계 스크립트
  drafts/<날짜>_<가게명>/             ← 임시저장 글 작업 폴더 (원본 백업·사진·post.md). git 제외
  scripts/draft/                      ← 임시저장 글 완성 도구
  scripts/post/                       ← 업로드 스크립트 (첫 실행 때 작성)
  .claude/skills/finish-draft/        ← /finish-draft
  .claude/skills/post/                ← /post
  .claude/skills/analyze-style/       ← /analyze-style
```

## 2. 트리거

| 상황 | 불러올 것 | 산출물 |
|---|---|---|
| 체험단 신청·수정·취소, 예약 작업 `체험단 신청` | `/apply-campaign` (정기 / URL / 취소 / 수정) | 판정표 `analysis/campaigns/runs/<날짜>.md` + 고정 형식 보고. 규칙 원본은 `docs/campaign-sites.md` |
| 체험단 작업 검증 ("체험단 검증해 줘", 매 `/apply-campaign` 실행 끝) | `campaign-checker` 에이전트 (읽기 전용) | 위반·보류 누락·신청서 형식·기록 누락 보고 |
| 체험단 글 (휴대폰으로 올린 콘텐츠) | `/post review/<폴더명>` | review.json 순서·분류·메모와 info.md로 초안 → 승인 → 발행. 시스템: `docs/systems/06-review-contents.md` |
| 휴대폰 사진 받기 | 웹(현황판 콘텐츠 탭, 네이버 로그인)으로 올린 것은 `node scripts/review/sync.mjs`, 집 Wi-Fi는 `review-server.cmd` (켜 두면 클라우드도 3분마다 받음) | `review/<날짜>_<가게명>/contents/` |
| 네이버 임시저장에 올려 둔 사진·메모로 글 완성 (기본 방식) | `/finish-draft [가게명]` | 사진 재배열·2~3장 묶음·얼굴 블러·조사·글 → 새 임시저장. 중간 허락 없음, 발행은 사용자 답 뒤. 시스템: `docs/systems/08-draft-writer.md` |
| "강남맛집 체험단 글이야", 또는 선정 목록에 있는 가게의 글 | `/finish-draft` + `docs/review-requirements.md` | 로그인해 조건 확인 → 글 수정 → 말투 정리 → 다시 검사. 마감일 먼저 알림 |
| 사용자가 네이버에서 글을 직접 고침 | `read-live.mjs` → `edits.py` (`/finish-draft` 0단계) | 무엇을·왜 고쳤는지 `docs/edit-requests.md` + 스킬 |
| 사용자가 글이나 방식을 고쳐 달라고 함 | `docs/edit-requests.md`에 한 줄 (묻지 않고) | `항상`이면 스킬·틀·가이드도 같은 커밋에서 수정 |
| 새 글 하나 올리기 (사진만 있어도 됨) | `/post <inbox 폴더명>` | (info.md 없으면 인터뷰로 작성) → research.md → draft.md → 승인 → 네이버 발행 → published/ 이동 |
| 문체 재분석 (직접 쓴 글 5~10개 쌓임, 초안 수정 반복, 방향 전환) | `/analyze-style` | `docs/style-guide.md` 갱신 |
| 네이버 페이지 읽기·검색·업로드 전부 | `ego-browser` 스킬 (유일한 경로) | — |
| 질문·결정이 필요할 때 | `grilling` 스킬 | 질문 1개 + 추천안 |
| 반복 실수나 새 규칙 발견 | — | 이 파일 또는 style-guide.md에 한 줄 추가 제안 |

## 3. 고정 결정 (바꾸려면 ADR)

- **브라우저**: 내장 브라우저와 Chrome 확장은 `naver.com` 차단. **ego-browser만** 쓴다. 네이버 로그인은 사용자가 ego-browser에서 직접 한다. 비밀번호를 받지 않는다. [adr/0002]
- **멈춤 2회**: ① 초안 승인 (research 요약 + 제목 후보 3개 + draft.md) ② 발행 직전 에디터 스크린샷. 발행 버튼은 ②에서 "발행" 답을 받은 뒤에만 누른다. [adr/0001] `/finish-draft`는 ① 없이 새 임시저장까지만 한다. [adr/0006] **발행은 사용자가 직접 한다 (2027-01-01).**
- **사실의 출처 우선순위**: `info.md` > 네이버 플레이스 > 다른 블로그. 충돌하면 덮어쓰지 않고 `[충돌]`로 표시해 ①에서 보고한다. [adr/0003]
- **다른 블로거의 주관 평가는 쓰지 않는다.** 3개 이상 글에서 반복된 내용만 "정보·팁" 문장으로 2차 가공한다. 판단어(맛있다/별로다)는 info.md에만 근거한다. [adr/0003] `/finish-draft`는 사실 2개 글 이상 기준. [adr/0006]
- **없는 사실은 지어내지 않는다.** 모르면 `[확인 필요]`로 남긴다.
- **네이버 요청 한도**: 글 1편당 플레이스 1페이지 + 블로그 검색 1회 + 열람 5개. 캡차가 뜨면 멈추고 사용자에게 알린다.
- **에디터 설정**: 카테고리 맛집, 전체 공개·검색 허용, 댓글·공감 허용, 지도는 위치 안내 바로 아래(본문 상단, 체험단 글도 같음), 동영상은 넣지 않음(사진·움짤만, 붙인 동영상은 모두 움짤로 변환), 태그 5~7개, **대표 사진은 주문한 메뉴를 모두 오려 테이블에 꽉 채운 `00.jpg`**(`cover.py`, 원본 음식 변형 금지, 본문 첫 사진으로 배치, 외관 금지), 즉시 발행 (예약은 info.md `발행시각:`이 있을 때만).

## 4. 명령

| 작업 | 명령 |
|---|---|
| 블로그 전체 글 수집 | `ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/analyze/fetch-posts.mjs')"` |
| 통계 | `python -I -X utf8 scripts/analyze/stats.py analysis/posts-full.json` |
| 읽기용 덤프 | `python -I -X utf8 scripts/analyze/dump.py analysis/posts-full.json analysis/posts-dump.md` |

ego-browser 스크립트는 작업 디렉터리를 상속하지 않으므로 **절대 경로**만 쓴다. PowerShell에서 한글이 든 스크립트는 반드시 `.mjs` 파일로 만들어 `import`한다.

## 5. 범위

- 1차: 맛집 카테고리만. 쇼핑·여행·일상은 템플릿(`post-template-<카테고리>.md`)을 추가해 확장한다. 폴더명의 카테고리 자리는 그때를 위해 유지한다.
- 사용자 평가(한줄평·별점·아쉬운 점)는 반드시 사용자가 쓴다. 대필 범위는 "사용자 메모를 사용자 문체로 펼치는 것"까지다.
