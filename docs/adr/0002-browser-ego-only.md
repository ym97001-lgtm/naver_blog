# 0002. 네이버 접근은 ego-browser만 사용

날짜: 2026-10-27

## 맥락

2026-10-27 확인 결과, Claude 내장 브라우저와 Chrome 확장(claude-in-chrome) 모두 `naver.com`을 안전 제한으로 차단한다. WebFetch도 `blog.naver.com`을 가져오지 못한다. ego-browser(ego-lite)는 접근이 되며, 모바일 블로그 API(`m.blog.naver.com/api/blogs/<id>/post-list`)도 페이지 안 `fetch`로 호출 가능했다.

## 결정

- 블로그 읽기, 네이버 검색, 플레이스 조회, 에디터 업로드 전부 **ego-browser 스크립트**(`ego-browser nodejs` + `.mjs` 파일)로 한다.
- 네이버 로그인은 사용자가 ego-browser 창에서 직접 한다. 자동화는 로그인 상태를 확인만 하고, 안 되어 있으면 멈추고 요청한다. 비밀번호·인증 정보를 받거나 저장하지 않는다.
- 태스크 스페이스는 목적별로 하나씩 재사용한다 (분석: `eenoeyh blog analysis`, 업로드: `eenoeyh post upload`).
- 네이버 요청 한도는 글 1편당 플레이스 1 + 검색 1 + 열람 5. 캡차가 뜨면 즉시 멈춘다.

## 결과

- 다른 브라우저 도구로 네이버에 접근하려는 시도를 반복하지 않는다.
- ego-browser 스크립트는 작업 디렉터리와 환경변수를 상속하지 않으므로 절대 경로를 쓰고, 한글이 든 코드는 `.mjs` 파일로 분리한다.
