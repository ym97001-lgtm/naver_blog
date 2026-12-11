# naver_blog

네이버 블로그 **공뚜니의 먹짱일기** (`blog.naver.com/eenoeyh`) 맛집 글을 Claude Code가 사용자 문체로 생성하고 업로드하는 자동화 프로젝트.

## 흐름

```
inbox/<날짜>_맛집_<가게명>/   (info.md + 01.jpg ...)
        │  /post <폴더명>
        ▼
research.md → draft.md → ① 초안 승인 → 네이버 에디터 입력 → ② 발행 직전 확인 → 발행
        │
        ▼
published/<폴더>  +  docs/posts.md 기록
```

문체 규칙은 `docs/style-guide.md`(블로그 전체 글 분석 결과)에 있고, `/analyze-style`로 가끔 갱신한다. 프로젝트 규칙과 트리거는 `CLAUDE.md`, 결정 이유는 `docs/adr/`.

## 실행 방법

1. Claude Code를 이 폴더에서 연다 (`CLAUDE.md`가 자동 로드된다).
2. ego-browser(ego-lite)가 설치되어 있어야 한다. 네이버는 ego-browser로만 접근된다. 그 창에서 네이버에 로그인해 둔다.
3. `docs/info-template-food.md`를 복사해 `inbox/<날짜>_맛집_<가게명>/info.md`를 채우고 사진을 `01.jpg`부터 번호순으로 넣는다.
4. Claude Code에서 `/post <폴더명>`.

분석 스크립트:

```bash
ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/analyze/fetch-posts.mjs')"
```

```bash
python -I -X utf8 scripts/analyze/stats.py analysis/posts-full.json
```

## 환경변수

없음. 네이버 인증 정보는 저장하지 않는다 (사용자가 브라우저에서 직접 로그인).

## 폴더 구조

`CLAUDE.md` 하네스 · `docs/` 스타일 가이드·템플릿·ADR·발행 기록 · `.claude/skills/` `/post`, `/analyze-style` · `scripts/analyze/` 블로그 수집·통계 · `scripts/post/` 업로드 스크립트(첫 실행 때 작성) · `analysis/` 수집 원본 · `inbox/` 대기 글 · `published/` 발행 완료 글. 사진 파일은 `.gitignore`로 저장소에 올라가지 않는다.
