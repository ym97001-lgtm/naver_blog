# 시스템 8: 임시저장 글 완성 (`/finish-draft`)

사용자가 휴대폰에서 네이버 임시저장에 사진·영상·메모를 올리면, 방문 흐름대로 정리하고 글을 써서 **새 임시저장 글**로 만든다. 절차는 `.claude/skills/finish-draft/SKILL.md`, 글 틀은 `docs/post-template-food.md`.

## 흐름

```
임시저장 원본 (읽기만)
  → read-draft.mjs       원본 백업 + 사진
  → find-place.mjs       지도·주소·영업시간·역 거리
  → research.mjs         같은 가게 글 5편 (공감 많은 순, 사실만)   keywords.mjs 검색어 확인
  → video_gif.py         붙인 영상 전부 → 움짤 (원본 파일 필요)
  → blur_faces.py        detect → 눈으로 확인 → apply → upload-blurred.mjs
  → post.md              사진 순서·묶음 먼저, 그다음 글
  → build.py             네이버 글 형식으로 변환 + 검사
  → write-draft.mjs      새 임시저장 → 화면 캡처
  → 사용자가 확인하고 "발행"
```

ego-browser 실행: `"$USERPROFILE/.local/share/ego/active_version_dir/ego-browser.exe" nodejs -e "await import('file:///C:/Users/user/Desktop/blog/scripts/draft/<파일>.mjs')"`. 네이버 로그인은 사용자가 그 창에서 직접 한다.

## 파일 (`scripts/draft/`)

| 파일 | 하는 일 | 설정 |
|---|---|---|
| `editor.mjs` | 편집기 열기, 작성 중 글 백업, 임시저장 목록·열기 (공용) | — |
| `read-draft.mjs` | 원본 → `original.json`, `photos/`, `photos.json`, 영상 목록 `videos/list.json`과 정지 화면 `videos/thumbs/` | `draft.config.json`: `blogId`, `logNo` 또는 `title`, `outDir` |
| `outline.py` | 글 구성 출력 | `<outDir>` |
| `find-place.mjs` | `place.json` (지도 블록 + 가게 정보) | `placeQuery`(가게명만), `placeAddress` |
| `research.mjs`, `top_posts.py` | 블로그·인플루언서 글 읽기, 수치 비교 | `research.config.json` |
| `keywords.mjs` | 네이버 자동완성 | 명령 인자 |
| `cover.py` | 대표사진 만들기: 원본 음식을 오려 가게 테이블에 꽉 채움 (생성·색 보정 없음) | `uv run --script` |
| `blur_faces.py` | 얼굴 찾기·가리기 | `uv run --script` |
| `video_gif.py` | 영상마다 장면표(`scan`) → 눈으로 구간 선택 → 움짤(`make`) → `photos/videoNN.gif` | `uv run --script`, `<outDir>/videos/` |
| `read-videos.mjs` | **발행된** 글의 영상 내려받기 (읽기만) | `publishedLogNo`, `outDir` |
| `upload-blurred.mjs` | 가린 사진과 영상 움짤 올리기 → `blurred.json` | |
| `build.py` | `post.md` → `result.json`, 빠진 사진·긴 줄·표시 검사, `notes.json`(사진마다 보이는 것, 다른 블로그에서 추가한 사실) 검사와 `check/match.md` | `<outDir> [--check]` |
| `read-live.mjs`, `published.mjs`, `edits.py` | 사용자가 네이버에서 직접 고친 부분 찾기 (임시저장 글은 에디터, 발행 글은 공개 페이지에서 읽음. 수정 화면은 열지 않는다) | `live.config.json`: `blogId`, `dirs` |
| `upload-video.mjs` | 영상 올리기 → `videos.json` (`[영상 n]`으로 배치). **사용자가 영상을 원할 때만** 쓴다 | `videoFile`, `videoTitle` |
| `write-draft.mjs` | 임시저장, `saved.json`, `check/` 화면 | |

`drafts/`와 설정 파일은 git에 올리지 않는다.

## 알아 둘 것

- **편집기 문서 직접 다루기:** `window.SmartEditor._editors.blogpc001`의 `getDocumentData()` / `setDocumentData()`. 이미 올라간 사진은 다시 올리지 않고 순서와 묶음만 바꿀 수 있다.
- **사진 업로드:** 파일 창은 한 번만 쓸 수 있다. `setFiles`에 **전부 한꺼번에** 넣고 "개별사진"을 고르면 된다 (2027-01-01 사진 5장 성공). 한 장씩 여러 번 올리면 두 번째부터 Windows 창이 떠서 멈춘다.
- **원본 보호:** 사용자가 결과 글을 직접 고친 뒤에는 `USER_EDITED_THE_POST`로 멈추고 `saved-by-user.json`에 남긴다. 덮어쓰지 않는다. `overwriteUserEdits`는 내가 만든 시험용 글에만 쓴다.
- **사용자가 지금 고치고 있을 수 있다.** 2027-01-01에 사용자가 글을 고친 직후 저장이 돌 뻔했다. 사용자가 글을 고친다고 하면 그 글 저장을 바로 멈추고 `read-live.mjs`부터 돌린다.
- **체험단 배너**는 사이트 주소를 그대로 쓰는 바깥 이미지(`internalResource: false`)다. 다시 저장해도 주소가 유지되는 것을 확인했다.
- **임시저장 글의 영상 파일은 내려받을 수 없다** (2027-01-02). 재생 키(`inkey`)는 발행된 글 페이지에만 있고, 편집기와 `내 동영상` 화면에는 없다. 원본 파일을 `videos/`에 넣으면 파일 크기, 재생 시간 순으로 임시저장 글의 영상 번호와 맞춘다.
- 영상 창의 `완료`는 `업로드 완료` 글자가 나온 뒤에 눌러야 먹는다.
- 나란히 놓는 사진의 너비는 가로세로 비율로 나눠 높이를 맞춘다.
- **저장 전 로딩 막:** 편집기에 `#nbm-loading-overlay`가 한동안 떠서 저장 버튼 클릭을 삼킨다. `write-draft.mjs`가 사라질 때까지 최대 25초 기다린다 (2027-01-03).
- **키워드 세기:** 긴 키워드 안에 들어 있는 짧은 키워드(`○○중식맛집` 안의 `○○중식`)는 따로 쓴 것만 센다. `build.py`에 `MISS`나 `ERRORS`가 있으면 `write-draft.mjs`를 돌리지 않는다.
- **영상 정지 화면:** 원본 영상이 없으면 `videos/thumbs/`에서 골라 3:4로 잘라 `faces/blurred/vNN.jpg`로 두고 사진처럼 쓴다. 새로 만든 `00.jpg`와 `vNN.jpg`는 `upload-blurred.mjs`로 먼저 올려야 `build.py`가 찾는다.
- **대표사진 접시가 사진 끝에서 잘렸으면:** 접시가 온전한 영상 정지 화면을 쓰거나(`"photo": "../videos/thumbs/NN_NN.jpg"`), 잘린 쪽을 캔버스 가장자리에 붙인다.
- 장소 검색은 지역명을 붙이면 안 나올 수 있다. 가게명만 넣고 주소로 고른다.
- 태그는 임시저장에 남지 않는다. 발행할 때 넣는다.
- 얼굴 모델은 `models/face_detection_yunet_2023mar.onnx` (OpenCV Zoo, MIT). 음식·조명을 얼굴로 잡거나 옆얼굴을 놓치므로 눈으로 확인하는 단계를 빼지 않는다. 영상은 움짤로 바꾼 뒤 검사한다.
- 하루 방문자 수는 `m.blog.naver.com/<아이디>`에 공개돼 있다.

## 점검

- `read-draft.mjs`의 `failed`가 0인지, `write-draft.mjs`가 `created` 또는 `updated`를 내는지.
- `EDITOR_CHANGED_THE_BLOCKS`가 나오면 네이버 문서 형식이 바뀐 것이다. 발행된 글을 수정 화면에서 열어(저장하지 않는다) `getDocumentData()`와 비교한다.
- `LOGIN_REQUIRED`, `WRONG_ACCOUNT`면 사용자에게 ego-browser에서 로그인해 달라고 한다.
