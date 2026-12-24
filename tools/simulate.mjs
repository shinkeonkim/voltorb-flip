// 게임과 같은 규칙으로 판을 만들어 solver 를 끝까지 돌린다: 레벨별 클리어율·계산 시간.
import { CONFIGS, enumerate, analyze } from '../deploy/site/solver.js';
import { deal, accepted } from './accept-rate.mjs';
const N = +process.argv[2] || 200;
const hint = (a) => [a.reduce((x, y) => x + y), a.filter((x) => !x).length];
for (let l = 1; l <= 8; l++) {
  const win = { 최저위험: 0, 클리어우선: 0, '최저위험(레벨모름)': 0 }; let ms = [], miss = 0, steps = 0;
  for (let t = 0; t < N; t++) {
    const c = CONFIGS[l - 1][t % 10]; let b; do b = deal(c); while (!accepted(b, c));
    const R = [0, 1, 2, 3, 4], rows = R.map((i) => hint(b.slice(i * 5, i * 5 + 5))), cols = R.map((i) => hint(R.map((j) => b[j * 5 + i])));
    for (const pol of Object.keys(win)) {
      const set = enumerate(rows, cols, pol.includes('모름') ? 0 : l), k = Array(25).fill(null);
      for (;;) {
        if (b.every((x, i) => x < 2 || k[i] != null)) { win[pol]++; break; }
        const t0 = performance.now(), a = analyze(set, k); ms.push(performance.now() - t0); steps++;
        if (a.state !== 'play') throw Error(a.state);
        if (a.clearProb == null) miss++;
        const i = pol === '클리어우선' && a.clearTile >= 0 ? a.clearTile : a.best;
        k[i] = b[i]; if (!b[i]) break;
      }
    }
  }
  ms.sort((a, b) => a - b);
  console.log(`Lv${l}`, Object.entries(win).map(([k, v]) => `${k} ${(100 * v / N).toFixed(1)}%`).join('  '), `| p50 ${ms[ms.length >> 1].toFixed(1)}ms p99 ${ms[ms.length * .99 | 0].toFixed(0)}ms max ${ms.at(-1).toFixed(0)}ms, 완전탐색 못함 ${(100 * miss / steps).toFixed(0)}%`);
}
