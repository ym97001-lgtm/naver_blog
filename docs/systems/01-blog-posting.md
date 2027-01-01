# 시스템 1: 블로그 글 자동 포스팅 (`/post`)

사진 폴더 + `info.md`로 공뚜니 문체의 맛집 글을 만들어 네이버 블로그 **공뚜니의 먹짱일기**(`blog.naver.com/eenoeyh`, 맛집 카테고리)에 올린다.

## 흐름

```
inbox/<YYYY-MM-DD>_맛집_<가게명>/ (사진 + info.md)
  → info.md 없으면 인터뷰로 작성 (가게 기본 → 메뉴·가격 → 평가 → 선택 항목)
  → research.md (네이버 플레이스 + 다른 블로그, 출처 URL 필수)
  → draft.md + 제목 후보 3개
  → [멈춤 ①] 사용자 초안 승인
  → ego-browser로 에디터에 입력 → 임시저장 → 스크린샷
  → [멈춤 ②] 사용자 "발행" 답
  → 발행 → docs/posts.md 기록 → published/로 폴더 이동
```

실행: Claude에게 `/post <폴더명>` (절차 전체는 `.claude/skills/post/SKILL.md`).

## 고정 규칙 (바꾸려면 ADR)

- 브라우저는 **ego-browser만** ([adr/0002](../adr/0002-browser-ego-only.md)). 스크립트는 `.mjs` 파일 + 절대 경로로 실행한다.
- 멈춤은 정확히 2번: ① 초안 승인 ② 발행 직전 ([adr/0001](../adr/0001-pipeline-and-checkpoints.md)).
- 사실의 출처 순서: `info.md` > 네이버 플레이스 > 다른 블로그. 다르면 `[충돌]`로 표시하고 덮어쓰지 않는다 ([adr/0003](../adr/0003-research-and-secondary-processing.md)).
- 다른 블로거의 주관 평가는 쓰지 않는다. 3개 이상 글에서 반복된 내용만 정보·팁 문장으로 바꾼다.
- 없는 사실은 지어내지 않고 `[확인 필요]`로 남긴다. 한줄평·별점·아쉬운 점은 사용자만 쓴다.
- 네이버 요청 한도: 글 1편당 플레이스 1페이지 + 블로그 검색 1회 + 열람 5~8개.
- 에디터 설정: 카테고리 맛집, 전체 공개·검색 허용, 댓글·공감 허용, 지도는 📌 블록 바로 아래, 태그 5~7개, 대표 사진은 메뉴가 가장 잘 보이는 음식 사진(외관 금지), 즉시 발행 (`info.md`에 `발행시각:`이 있을 때만 예약).

## 관련 파일

| 파일 | 내용 |
|---|---|
| `docs/style-guide.md` | 문체·구조 규칙 (매번 읽음) |
| `docs/post-template-food.md` | 맛집 글 섹션 순서 |
| `docs/info-template-food.md` | `info.md` 양식 |
| `docs/posts.md` | 발행 기록 (같은 가게 중복 확인) |
| `docs/edit-requests.md` | 사용자가 고쳐 달라고 한 것 누적 (어디를·어떻게·왜) |
| `scripts/post/README.md` | 조사·업로드 스크립트 순서, **네이버 에디터 셀렉터 표** |
| `scripts/post/*.mjs` | `research-place`, `research-place-apollo`, `research-blogs`, `open-editor`, `write-body` |

## 현재 막힌 곳 (2026-12-11)

- 에디터 사진 업로드가 **첫 장만 성공**하고 두 번째부터 Windows 파일 선택 창이 떠서 멈춘다. **해결 방법 확인(2027-01-01): 한꺼번에 선택하면 된다** ([08](08-draft-writer.md)의 `upload-blurred.mjs`). `write-body.mjs`에는 아직 적용하지 않았다. 이전에 적어 둔 대안 2개(로컬 HTTP 서버 + 드롭 주입 / 한 번에 여러 장 선택)는 `docs/worklog.md`에 있다.
- 발행 스크립트 `publish.mjs`는 아직 없다.
- 대기 중인 글: `inbox/2026-09-06_맛집_꽃게집` (초안 승인 완료, 업로드 대기).

## 점검

- `ego-browser`가 설치돼 있고 네이버에 `eenoeyh` 계정으로 로그인돼 있는지.
- `scripts/post/open-editor.mjs` 실행 시 `WRONG_ACCOUNT`가 나오지 않는지.
