# inbox

발행 대기 폴더. 글 하나당 폴더 하나.

가장 간단한 사용법: 폴더를 하나 만들고 사진만 넣은 뒤 `/post <폴더명>`. info.md는 Claude가 인터뷰해서 대신 쓰고, 폴더 이름도 규칙대로 바꿔 준다.

```
inbox/아무이름/
  01.jpg       ← 대표 사진 (첫 사진)
  02.jpg ...   ← 파일명 순서 = 글 순서
```

직접 쓰고 싶으면 `docs/info-template-food.md`를 복사해 `info.md`로 넣는다. 발행되면 폴더가 `published/`로 옮겨진다.
