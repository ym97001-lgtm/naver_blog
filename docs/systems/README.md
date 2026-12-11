# 공뚜니 블로그 시스템 지침 (총괄)

이 폴더는 **컴퓨터가 망가지거나 새 PC로 옮겨도** 이 저장소만 받아서 같은 시스템을 다시 세우고 운영할 수 있게 만든 지침서다.
Claude와 사람 모두 이 문서부터 읽는다. 시스템이 바뀌면 같은 작업 안에서 해당 문서를 함께 고친다.

## 시스템 목록

| # | 시스템 | 지침 | 상태 (2026-12-11) |
|---|---|---|---|
| 1 | 블로그 글 자동 포스팅 (`/post`) | [01-blog-posting.md](01-blog-posting.md) | 조사·초안 동작, 업로드는 사진 2장째부터 막힘 |
| 2 | 문체 분석 (`/analyze-style`) | [02-style-analysis.md](02-style-analysis.md) | 동작 (2026-10-27 1차 분석) |
| 3 | 체험단 신청·취소 | [03-campaign-apply.md](03-campaign-apply.md) | 강남맛집 매일 자동 신청 운영 중, 리뷰노트·리뷰플레이스 수동 |
| 4 | 체험단 현황판 (웹) | [04-campaign-dashboard.md](04-campaign-dashboard.md) | Vercel 배포 운영 중 |
| 5 | 블로그 활성화 (이웃·댓글·공감) | [05-blog-activation.md](05-blog-activation.md) | 규칙만 있음, 미구현 |

사용자 지시·결정의 날짜별 기록: [../decisions-log.md](../decisions-log.md)

## 새 PC에서 다시 세우기

1. **저장소 받기**: `git clone https://github.com/ym97001-lgtm/naver_blog` → 바탕화면 `blog` 폴더로.
   - 사진·조사 원본(json)은 저장소에 없다 (`.gitignore`). 사진은 휴대폰·클라우드 원본에서 다시 넣는다.
2. **Claude 데스크톱 앱 + Claude Code** 설치, 작업 폴더를 `blog`로 연다. 루트 `CLAUDE.md`가 자동으로 읽힌다.
3. **브라우저 도구**
   - Chrome + `Claude in Chrome` 확장: 체험단 사이트용. 각 사이트에 사용자가 직접 로그인한다.
   - `ego-browser`: 네이버(blog.naver.com, 플레이스, 에디터) 전용. 다른 브라우저 도구는 naver.com이 막혀 있다. 네이버 로그인은 사용자가 ego-browser 창에서 직접 한다.
4. **도구**: Node.js(LTS), Python 3, git, GitHub 로그인. 현황판 배포에는 Vercel 계정 연결이 필요하다 (GitHub `main` push만으로 자동 배포).
5. **예약 작업 복구**: [scheduled-tasks/](scheduled-tasks/)의 프롬프트로 Claude 데스크톱 예약 작업을 다시 만든다 (이름·주기는 각 파일 맨 위).
6. **확인**: 각 시스템 문서의 "점검" 항목을 한 번씩 실행한다.

## 지킬 것 (모든 시스템)

- **공개 저장소다.** 비밀번호·이메일·전화번호·API 비밀 키·대화 원문은 커밋하지 않는다. 대화는 원문 대신 결정 사항만 [decisions-log](../decisions-log.md)에 요약한다.
- 비밀번호는 Claude가 받거나 입력하지 않는다. 로그인은 항상 사용자가 한다. 캡차가 뜨면 멈추고 알린다.
- 신청서 제출·취소, 글 발행, 댓글 게시처럼 밖으로 드러나는 일은 각 문서의 확인 규칙을 따른다.

## 이 문서들을 계속 최신으로 유지하는 규칙

- 시스템을 새로 만들거나 절차·규칙·주소·셀렉터가 바뀌면, **그 작업의 커밋에 해당 `docs/systems/0N-*.md` 수정을 같이 넣는다.**
- 사용자가 새 지시("앞으로 ~해", "이런 건 하지 마")를 하면 [decisions-log](../decisions-log.md)에 날짜와 함께 한 줄 추가하고, 해당 시스템 문서의 규칙에도 반영한다.
- 새 시스템이 생기면 위 표에 한 줄과 `0N-<이름>.md`를 추가한다.
- 예약 작업 프롬프트를 바꾸면 `scheduled-tasks/`의 사본도 같이 바꾼다.
