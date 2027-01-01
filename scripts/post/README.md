# /post 스크립트 (ego-browser)

모든 스크립트는 `scripts/post/research.config.json`을 읽는다. 글마다 이 파일의 값만 바꾼다.

```json
{
  "query": "꽃게집 회기",              // 플레이스 검색어: 가게명 + 지역
  "blogQuery": "회기 꽃게집 간장게장", // 블로그 검색어 (비우면 query)
  "placeId": "2016571616",            // research-place.mjs 결과에서 복사
  "excludeBlogId": "eenoeyh",
  "openLimit": 8,
  "outDir": "C:/Users/USER/Desktop/blog/inbox/<폴더>/"
}
```

실행: `ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/post/<파일>.mjs')"`

## research 단계 (2026-10-28 검증)

| 순서 | 파일 | 하는 일 | 산출물 |
|---|---|---|---|
| 1 | `research-place.mjs` | 플레이스 검색 → 후보 목록 출력 → 첫 결과 id 저장 | `place-raw.json` (RESULTS에서 placeId 확인해 config에 적기) |
| 2 | `research-place-apollo.mjs` | 홈·메뉴 탭의 `window.__APOLLO_STATE__` 저장 + 홈 전체 접근성 스냅샷 | `place-apollo.json`, `place-home-snapshot.txt` |
| 3 | `research-blogs.mjs` | 모바일 블로그 검색 상위 10 → openLimit개 열람, 공감·댓글·본문·협찬 여부 | `blogs-raw.json` |
| 4 | (로컬) | `blogs-raw.json` → `blogs-dump.md`로 풀어 읽고 `research.md` 작성 | `research.md` |

알게 된 것
- `m.place.naver.com` 페이지는 `document.body.innerText`가 거의 비어 나온다. **접근성 스냅샷(`page.snapshot({scope:"full_page"})`)** 또는 **`__APOLLO_STATE__`**(PlaceDetailBase, PlaceMenuItem, VisitorReviewStatsResult, FsasReview)에서 읽는다.
- 플레이스에 영업시간이 미등록인 가게가 있다(`isBizHourMissing: true`). 그때는 블로그 3곳 이상이 일치하는 값을 쓴다.
- 플레이스 첫 진입 때 **위치 권한 팝업**이 뜬다. 브라우저 권한은 사용자가 닫아야 하며, 그 뒤 스크립트는 `listTaskSpaces()`로 이름을 찾아 `takeOverTaskSpace(id)`로 이어받는다 (각 스크립트 상단에 들어 있음).
- 모바일 블로그 글의 공감·댓글 수는 본문 끝 텍스트 `공감 N` / `댓글 N` 패턴으로 읽힌다. 글 본문이 300자대면 사진 위주 글이므로 사실 확인에만 쓴다.
- 태스크 스페이스 이름: `eenoeyh post research`. 업로드는 `eenoeyh post upload`(별도).

## upload 단계 (2026-10-28 부분 검증)

| 파일 | 하는 일 | 상태 |
|---|---|---|
| `open-editor.mjs` | 글쓰기 페이지 열기, 로그인·계정 일치 확인(다른 계정이면 WRONG_ACCOUNT), 접근성 스냅샷 저장 | 동작 |
| `write-body.mjs` + `upload.config.json` | draft.md → 제목·본문·이모지·사진·지도·인용구·구분선·스티커 입력 → 저장(임시저장) → 스크린샷 | 사진 2장째부터 막힘 (아래) |
| `publish.mjs` | 카테고리·태그·공개 설정 → 승인 뒤 발행 → URL | 미작성 |

글쓰기 URL: `https://blog.naver.com/<blogId>/postwrite` (PC SmartEditor ONE). 로그인된 계정이 블로그 주인이 아니면 "삭제되었거나 존재하지 않는 게시물" 알림 뒤 그 계정 블로그로 튕긴다.

### 확정된 에디터 셀렉터·동작

| 요소 | 방법 | 비고 |
|---|---|---|
| 제목 | `click("loc=css:.se-title-text")` → `keyboard.insertText` | |
| 본문 첫 문단 | `click("loc=css:article.se-components-wrap .se-component.se-text .se-placeholder")` | 빈 문단은 높이 0이라 locator 클릭 실패 |
| 줄바꿈 | `keyboard.press("Enter")` | 빈 줄 = Enter 두 번 |
| 이모지 | 텍스트와 **분리해서** `insertText` | 한 호출에 섞으면 앞 텍스트가 사라짐. `keyboard.type(이모지)`는 중복 입력 |
| 끝에 새 문단 | `.se-canvas-bottom-button`("본문 추가")를 scrollIntoView 후 좌표 클릭 | 인용구·스티커·사진·지도 뒤에 빠져나오는 유일하게 확인된 방법. ArrowDown·캔버스 아래 클릭은 제목으로 튐 |
| 사진 | `waitForFileChooser()` 무장 → `.se-image-toolbar-button` 클릭 → `setFiles([abs])` | **첫 장만 성공.** 2장째부터 OS 파일창이 떠서 ego 전체가 멈춤. **해결: 한 번에 전부 `setFiles([...])` → 배치 팝업에서 "개별사진"** (`scripts/draft/upload-blurred.mjs`, 2027-01-01) |
| 장소 | `.se-map-toolbar-button` → `fill('input[placeholder="장소명을 입력하세요."]')` → Enter → `li.se-place-map-search-result-item` 중 주소 일치 항목 클릭 → 버튼 **"추가"** → 버튼 **"확인"** | 추가를 안 누르면 확인이 안 먹음 |
| 인용구 | `.se-insert-quotation-default-toolbar-button` → 줄마다 insertText/Enter → "본문 추가"로 빠져나옴 | 더블 Enter·ArrowDown은 출처 칸/제목으로 감 |
| 구분선 | `.se-insert-horizontal-line-default-toolbar-button` | 바로 뒤에 빈 문단이 자동 생성·포커스됨 |
| 스티커 | `.se-sticker-toolbar-button`(토글) → 패널 `.se-sidebar-container-sticker` → 좌표 클릭 (1346×895 뷰포트 기준: "그럼 시작합니다" (1288,268), "추천" (1105,448), 곰돌이 팩이 기본 선택) | 패널 내부 요소는 `span.se-sidebar-sticker`. elementFromPoint로 패널 안인지 확인 후 클릭 |
| 임시저장 | `.se-header button` 중 텍스트가 `저장`으로 시작하는 버튼 | 옆 숫자는 임시저장 글 수 |
| 팝업 | `.se-popup` 안 `취소`/`팝업 닫기` 버튼. `.se-popup-dim`이 있으면 모든 클릭이 막힘 | |
| 문서 복제 | `article.se-components-wrap`이 2개(미러) → 항상 `querySelector`(첫 번째)만 쓴다 | |
| 발행 버튼 | `.se-header` "발행" (팝오버에 카테고리·공개·태그) | 미검증 |
