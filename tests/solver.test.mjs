import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCEPT, CONFIGS, analyze, checkHints, enumerate, hintOk, nextLevel, voltsFor } from '../deploy/site/solver.js';
import { accepted, deal } from '../tools/accept-rate.mjs';

let s = +(process.env.SEED || 7);
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = [0, 1, 2, 3, 4], hint = (a) => [a.reduce((x, y) => x + y), a.filter((x) => !x).length];
const hints = (b) => [R.map((i) => hint(b.slice(i * 5, i * 5 + 5))), R.map((i) => hint(R.map((j) => b[j * 5 + i])))];
const board = (l) => { const c = CONFIGS[l][(rnd() * 10) | 0]; for (;;) { const b = deal(c, rnd); if (accepted(b, c)) return b; } };

test('힌트 검사', () => {
  assert.ok(hintOk(15, 0) && hintOk(0, 5) && !hintOk(1, 3) && !hintOk(13, 1));
  assert.deepEqual(voltsFor(0), [5]);
  const [r, c] = hints(board(3));
  assert.equal(checkHints(r, c), null);
  assert.equal(checkHints(r.map((h, i) => (i ? h : [h[0] + (h[0] < 3 * (5 - h[1]) ? 1 : -1), h[1]])), c), 'sum');
});

test('나열: 진짜 보드가 늘 들어 있고, 나온 보드는 모두 힌트에 맞고 겹치지 않는다', () => {
  for (let t = 0; t < 160; t++) {
    const b = board(t % 8), [r, c] = hints(b), e = enumerate(r, c, (t % 8) + 1), seen = new Set();
    assert.equal(e.usedLevel, (t % 8) + 1);
    for (let k = 0; k < e.n; k++) { const x = [...e.cells.subarray(k * 25, k * 25 + 25)]; seen.add(x.join('')); if (k % 97 === 0) assert.deepEqual(hints(x), [r, c]); }
    assert.equal(seen.size, e.n);
    assert.ok(seen.has(b.join('')));
  }
});

test('확률 보정: 예측한 찌리리공 확률과 실제 비율이 맞는다', () => {
  const bin = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (let t = 0; t < 2400; t++) {
    const b = board(t % 8), a = analyze(enumerate(...hints(b), (t % 8) + 1), Array(25).fill(null), false);
    a.p.forEach((p, i) => { const k = bin[Math.min(9, (p[0] * 10) | 0)]; k[0]++; k[1] += p[0]; k[2] += b[i] === 0; if (p[0] === 0) assert.notEqual(b[i], 0); });
  }
  for (const [n, want, got] of bin) if (n > 500) assert.ok(Math.abs(want - got) / n < 0.02, `${n}칸: 예측 ${want / n} 실제 ${got / n}`);
});

test('완전 탐색: 예측한 클리어 확률만큼 실제로 이긴다', () => {
  let want = 0, got = 0, n = 0, va = 0;
  for (let t = 0; t < 400; t++) {
    const b = board(t % 8), set = enumerate(...hints(b), (t % 8) + 1), k = Array(25).fill(null);
    let a = analyze(set, k);
    if (a.clearProb === null) continue;
    n++; want += a.clearProb; va += a.clearProb * (1 - a.clearProb);
    while (a.state === 'play') { k[a.clearTile] = b[a.clearTile]; if (b.every((x, i) => x < 2 || k[i] !== null)) break; a = analyze(set, k); }
    if (!k.includes(0)) got++;
  }
  // 표본이 작으니 고정 폭이 아니라 표준오차로 본다(시드 고정이라 결과는 늘 같다)
  assert.ok(n > 150 && Math.abs(want - got) < 3.5 * Math.sqrt(va), `${n}판: 예측 ${want / n} 실제 ${got / n}`);
});

test('추천은 배수 가능성이 있는 칸 중 찌리리공 확률이 가장 낮다', () => {
  for (let t = 0; t < 80; t++) {
    const a = analyze(enumerate(...hints(board(t % 8)), 0), Array(25).fill(null));
    const low = Math.min(...a.p.filter((p) => p[2] + p[3] > 0).map((p) => p[0]));
    assert.ok(a.p[a.best][0] <= low + 1e-9);
    if (a.bestProb !== null) assert.ok(a.bestProb <= a.clearProb + 1e-9);
  }
});

test('상태: 졌음·이김·모순·없는 레벨', () => {
  const b = board(0), [r, c] = hints(b), set = enumerate(r, c, 1), k = Array(25).fill(null);
  k[b.indexOf(0)] = 0;
  assert.equal(analyze(set, k).state, 'lost');
  assert.equal(analyze(set, b.map((x) => (x > 1 ? x : null))).state, 'won');
  const bad = Array(25).fill(null); bad.fill(3, 0, 5);
  assert.equal(analyze(set, bad).state, 'impossible');
  assert.equal(enumerate(r, c, 8).usedLevel, 0); // 1레벨 힌트를 8레벨로 넣으면 모름으로 푼다
});

test('다음 레벨', () => {
  const g = (won, lost, flipped) => ({ won, lost, flipped });
  assert.equal(nextLevel(3, [g(true, false, 9)]), 4);
  assert.equal(nextLevel(7, [g(true, false, 9)]), 7);
  assert.equal(nextLevel(5, [g(false, true, 2)]), 2);
  assert.equal(nextLevel(5, [g(false, true, 0)]), 1);
  assert.equal(nextLevel(5, [g(false, true, 6)]), 5);
  assert.equal(nextLevel(6, Array(5).fill(g(true, false, 8))), 8);
  assert.equal(nextLevel(8, [g(false, true, 7)]), 7);
});

test('통과율 표가 구성 표와 짝이 맞는다', () => assert.ok(ACCEPT.length === 8 && ACCEPT.every((l) => l.length === 10 && l.every((x) => x > 0.3 && x < 1))));
