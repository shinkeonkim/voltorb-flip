# 찌리리공 뒤집기 도우미

포켓몬스터 하트골드·소울실버의 찌리리공 뒤집기에서 다음에 열 칸을 알려 주는 웹 사이트. https://voltorbflip.shinkeonkim.com

- 숫자 키패드로 힌트를 연달아 넣거나, 카메라·사진으로 하단 화면을 읽는다.
- 찌리리공 확률이 가장 낮은 칸을 추천한다. 열어서 나온 카드를 누르면(또는 카메라가 읽으면) 바로 다음 추천이 나온다.
- 계산과 인식은 모두 브라우저에서 한다. 서버로 보내는 것은 없다.

## 구조

빌드가 없는 정적 사이트다. `deploy/site/` 의 파일이 그대로 배포된다.

| 파일 | 하는 일 |
|---|---|
| `solver.js` | 힌트에 맞는 보드를 모두 나열하고, 게임의 생성 규칙대로 무게를 매겨 칸별 확률을 구한다. 후보가 600개 이하이면 클리어 확률까지 완전 탐색한다 |
| `reader.js`, `digits.js` | 영상에서 보드 위치를 찾고 숫자·카드를 읽는다(외부 라이브러리 없음) |
| `camera.js` | 카메라·사진 입력과 영상 위 표시 |
| `app.js`, `style.css` | 화면과 입력 |

보드 생성 규칙(레벨별 구성 10개, 공짜 배수 카드 제한, 다음 레벨)은 [pret/pokeheartgold](https://github.com/pret/pokeheartgold) 의 `src/voltorb_flip/voltorb_flip_game.c` 를 따른다.

추천 순서: 2·3이 나올 수 있는 칸 중 찌리리공 확률이 가장 낮은 칸. 같으면 클리어 확률이 높은 칸.
레벨별 300판 모의 결과 클리어율(레벨을 넣었을 때): 1레벨 85%, 2레벨 65%, 3레벨 58%, 4레벨 47%, 5레벨 36%, 6레벨 34%, 7레벨 25%, 8레벨 29%.

## 개발

```bash
npm start   # http://localhost:8080 (카메라는 localhost 나 https 에서만 열린다)
npm test
node tools/simulate.mjs 50
```

## 배포

`main` 에 merge 하면 ArgoCD(oh-my-homelab `helm-charts/apps/voltorb-flip.yaml`)가 `deploy/` 를 동기화한다. 이미지 빌드는 없다 — 공개 nginx 이미지에 사이트 파일을 ConfigMap 으로 올린다. 파일을 더하면 `deploy/kustomization.yaml` 의 목록에도 더한다(테스트가 확인한다). ConfigMap 한도는 1MiB 이다.

팬이 만든 비공식 도구이며 Nintendo·Game Freak 과 관계없다.
