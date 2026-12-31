# 숫자 분류기 학습과 인식 평가

`deploy/site/digits.js` 를 다시 만들거나 `reader.js` 를 고친 뒤 정확도를 잴 때만 쓴다. Python 3 + numpy, Pillow, torch.

게임 그래픽은 레포에 넣지 않는다. [pret/pokeheartgold](https://github.com/pret/pokeheartgold) 의
`files/application/voltorb_flip/` 에서 `voltorb_flip_00000000.NCLR`, `_00000002.png`, `_00000004.NSCR` 를 받아 `ref/` 에 둔다.

```bash
for s in 1 2 3 4 5 6; do python3 gen.py ref g$s.npz 900 $s & done; wait   # 숫자 조각 16만 개
python3 train.py ../../deploy/site/digits.js                               # 약 10초
node -e "import('../../deploy/site/solver.js').then(m=>console.log(JSON.stringify(m.CONFIGS)))" > cf.json
python3 mkframes.py ref frames 45 7 cf.json                                # 원근·흐림·노이즈를 넣은 합성 카메라 프레임
node evalread.mjs $PWD/../../deploy/site frames
```

2026-12-31 결과(`mkframes.py` 를 45장씩 시드 7·8·9·10 으로 돌린 합성 180장): 한 프레임만으로 힌트 20개를 모두 맞힌 것 175장,
카드 4,481/4,500칸. 같은 프레임을 네 번 이어 넣어 확정까지 간 것 150장, 그중 틀린 확정 0건.
실제 DS 를 찍은 사진으로는 아직 재지 않았다.
