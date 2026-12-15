# 시스템 2: 문체 분석 (`/analyze-style`)

블로그의 지난 글을 모두 모아 구조·문체 통계를 내고 `docs/style-guide.md`를 갱신한다. `/post`가 초안을 쓸 때 이 가이드를 따른다.

## 언제 돌리나

- 사용자가 직접 쓴 글이 5~10개 쌓였을 때
- `docs/style-feedback.md`가 5줄 이상일 때 (초안 수정이 반복됨)
- 글 방향을 바꿀 때. 글마다 돌리지 않는다.

## 절차 (자세한 것은 `.claude/skills/analyze-style/SKILL.md`)

1. 수집 (ego-browser, 모바일 API, 글당 요청 1회):
   `ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/analyze/fetch-posts.mjs')"`
   → `analysis/posts-list.json`, `analysis/posts-full.json` (이전 파일은 `analysis/archive/<날짜>/`로)
   → 문단 서식·사진 배치·캡션·스티커 팩까지 저장하고, 글마다 샘플 사진 4장을 `analysis/photos/<logNo>/`에 받는다 (git 제외). 사진은 네이버 referer가 있어야 받아진다.
2. 통계: `python -I -X utf8 scripts/analyze/stats.py analysis/posts-full.json`
3. 읽기용 덤프: `python -I -X utf8 scripts/analyze/dump.py analysis/posts-full.json analysis/posts-dump.md`
4. 기존 가이드와 **차이만** 정리해 사용자 승인 후 `docs/style-guide.md`에 반영, `style-feedback.md`는 비운다.

## 점검

- `analysis/posts-full.json`의 글 수가 블로그 글 수와 같은지.
- 수집 로그의 `styled paras`가 전부 0이면 서식 셀렉터(`se-text-paragraph-align-*`, `se-fs-*`)가 바뀐 것이다. 글 하나의 HTML을 스냅샷으로 보고 `fetch-posts.mjs`의 `extract()`를 고친다.
- 2026-12-15 확장분은 가짜 SmartEditor 페이지로만 검증했다. 첫 실제 수집 때 위 항목과 `analysis/photos/`가 채워졌는지 확인한다.
