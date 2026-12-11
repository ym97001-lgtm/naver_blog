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
2. 통계: `python -I -X utf8 scripts/analyze/stats.py analysis/posts-full.json`
3. 읽기용 덤프: `python -I -X utf8 scripts/analyze/dump.py analysis/posts-full.json analysis/posts-dump.md`
4. 기존 가이드와 **차이만** 정리해 사용자 승인 후 `docs/style-guide.md`에 반영, `style-feedback.md`는 비운다.

## 점검

- `analysis/posts-full.json`의 글 수가 블로그 글 수와 같은지.
