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

## upload 단계 (아직 없음)

첫 실제 발행 때 작성한다. 예정 파일: `open-editor.mjs`(글쓰기 페이지·로그인 확인·임시저장 팝업), `write-body.mjs`(draft.md → 제목·본문·사진·지도·인용구·구분선·스티커), `publish.mjs`(태그·카테고리·공개 설정 → 승인 뒤 발행 → URL).

원칙: 로그인은 사용자가 직접, 발행 버튼은 체크포인트 ② 승인 뒤 별도 스크립트로만, 셀렉터는 `loc=role:` 우선.

### 확정된 에디터 셀렉터 (첫 실행 때 채움)

| 요소 | 셀렉터 | 비고 |
|---|---|---|
| 제목 입력 | | |
| 본문 영역 | | |
| 사진 버튼 | | |
| 장소 버튼 | | |
| 인용구 버튼 | | |
| 구분선 버튼 | | |
| 스티커 버튼 | | |
| 발행 버튼 | | |
| 카테고리 선택 | | |
| 태그 입력 | | |
