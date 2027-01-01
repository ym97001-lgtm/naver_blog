---
name: analyze-style
description: 공뚜니 블로그(eenoeyh)의 전체 글을 ego-browser로 수집해 구조·문체 통계를 내고 docs/style-guide.md를 갱신한다. 사용자가 "/analyze-style", "문체 다시 분석해", "스타일 가이드 갱신"이라고 하거나, 직접 쓴 글이 5~10개 쌓였거나 edit-requests.md에 새 요청이 5줄 이상 쌓였을 때 사용한다. 글마다 실행하지 않는다.
---

# /analyze-style

산출물은 `docs/style-guide.md` 하나다. 기존 가이드를 **덮어쓰지 않고 차이만 반영**하며, 바뀐 규칙은 사용자 승인 뒤에 저장한다.

## 1. 수집

```
ego-browser nodejs -e "await import('file:///C:/Users/USER/Desktop/blog/scripts/analyze/fetch-posts.mjs')"
```

- 태스크 스페이스 `eenoeyh blog analysis`를 재사용한다.
- 결과: `analysis/posts-list.json`, `analysis/posts-full.json`. 실행 전 기존 파일은 `analysis/archive/<날짜>/`로 옮긴다.
- 수집은 모바일 API(`/api/blogs/eenoeyh/post-list`)와 모바일 글 페이지만 쓴다. 글 수가 많아도 한 글당 페이지 요청 1회다.
- 2026-12-15부터 함께 저장하는 것: 문단별 서식(`fmt`: 정렬·글자 크기·글꼴·색·배경·굵게·밑줄), 인용구·구분선 스타일(`layout`), 사진 블록 배치(`kind`: single/group/collage/slide/strip)·캡션·사진 크기, 스티커 팩. 그리고 글마다 샘플 사진 4장을 `analysis/photos/<logNo>/`에 받는다 (git 제외, 스크립트의 `SAMPLE_PHOTOS`로 조절, 0이면 안 받음).
- 이 PC에 `ego-browser`가 없으면 수집을 하지 못한다. 사용자에게 설치를 요청하고, 그동안은 기존 `posts-full.json`으로 분석한다.

## 2. 통계와 덤프

```
python -I -X utf8 scripts/analyze/stats.py analysis/posts-full.json > analysis/stats.txt
python -I -X utf8 scripts/analyze/dump.py analysis/posts-full.json analysis/posts-dump.md
```

## 3. 가중치

- `docs/posts.md`에서 비고가 `자동화 이전 글`이거나 `직접 작성`인 글, 그리고 `published/*/draft.md`와 최종 글이 다른(사용자가 고친) 글을 **1순위** 근거로 삼는다.
- Claude가 쓰고 수정 없이 발행된 글은 **참고만** 한다. 이 글들로 가이드를 강화하면 순환이 생긴다.
- `docs/edit-requests.md`의 `항상` 항목은 모두 규칙 후보로 다룬다.

## 4. 분석 항목 (style-guide.md의 장 번호와 같다)

1. 수치 기준: 글자 수, 줄 수, 줄 길이, 사진 수, 제목 길이, 태그 수, ㅎㅎ·이모지·되묻기 빈도. 중앙값과 범위.
2. 글 구조: 14단계 순서가 유지되는지, 새 섹션이 생겼는지, 빈도.
3. 제목 공식과 후킹 유형.
4. 태그 공식.
5. 문체: 종결어미 분포, 줄바꿈, 어휘(새로 등장한 유행어), 이모지, 화자 캐릭터(새로 반복되는 자기 설정), 솔직함(아쉬운 점 빈도), 사진 코멘트.
6. 하지 않는 것.
7. 예문: 새 글에서 3~5개 교체.
8. 서식: `stats.txt`의 FORMATTING·PHOTO LAYOUT 절. 가운데 정렬 비율, 본문 외 글자 크기(어디에 쓰나), 색·형광펜, 굵게, 인용구 스타일, 사진 배치 종류. 덤프에서 `<center fs19 ...>` 표시로 위치를 확인한다.
9. 사진 보정: `analysis/photos/`의 샘플 사진을 직접 열어 본다. 자르기 비율, 밝기·색감(필터), 사진 위 글씨·스티커, 모자이크 여부.

`analysis/posts-dump.md`를 **직접 읽어서** 판단한다. 통계만으로 규칙을 바꾸지 않는다.

## 5. 반영

1. 기존 `docs/style-guide.md`와의 차이를 "바뀐 규칙 / 추가 / 삭제" 표로 사용자에게 보여준다. 근거는 글 제목과 횟수로.
2. 승인되면 `docs/style-guide.md`를 갱신하고, 맨 위 "분석 기준" 줄에 글 수와 기간, 분석일을 바꾼다.
3. `docs/edit-requests.md`는 지우지 않고 `반영된 곳`만 갱신한다.
4. 보고: 바뀐 규칙 수, 근거 글 수, 다음 재분석 권장 시점.
