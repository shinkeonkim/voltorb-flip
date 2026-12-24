// 구성마다 「다시 뽑기」에 걸리지 않을 비율을 몬테카를로로 구한다. 결과를 solver.js 의 ACCEPT 에 옮겨 적는다.
import { CONFIGS } from '../deploy/site/solver.js';
let s = 12345;
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function deal([V, a, b], r = rnd) {
  const x = [...Array(V).fill(0), ...Array(a).fill(2), ...Array(b).fill(3)];
  while (x.length < 25) x.push(1);
  for (let i = 24; i; i--) { const j = (r() * (i + 1)) | 0; [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
export function accepted(b, [, , , per, all]) {
  const vr = [0, 0, 0, 0, 0], vc = [0, 0, 0, 0, 0], fr = [0, 0, 0, 0, 0], fc = [0, 0, 0, 0, 0];
  b.forEach((x, i) => { if (!x) { vr[(i / 5) | 0]++; vc[i % 5]++; } });
  let f = 0;
  b.forEach((x, i) => { const r = (i / 5) | 0, c = i % 5; if (x > 1 && (!vr[r] || !vc[c])) { f++; fr[r]++; fc[c]++; } });
  return f < all && Math.max(...fr, ...fc) < per;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const N = +process.argv[2] || 300000;
  console.log(JSON.stringify(CONFIGS.map((l) => l.map((c) => { let k = 0; for (let i = 0; i < N; i++) k += accepted(deal(c), c); return +(k / N).toFixed(4); }))).replace(/\],/g, '],\n  '));
}
