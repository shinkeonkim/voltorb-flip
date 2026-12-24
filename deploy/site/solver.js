// 찌리리공 뒤집기 solver — DOM 의존 없음(브라우저 worker 와 node 테스트가 같이 쓴다).
//
// 보드 생성 규칙은 게임 원본(pret/pokeheartgold src/voltorb_flip/voltorb_flip_game.c)을 따른다.
//  - 레벨마다 구성 10개가 같은 확률(10%)로 뽑힌다.
//  - 카드를 무작위로 놓고, 「공짜 배수 카드」(찌리리공 0개인 줄·칸에 있는 ×2·×3)가 한도 이상이면 다시 놓는다.
// 그래서 어떤 보드의 확률 = Σ(그 보드를 만들 수 있는 구성) 1 / (그 구성이 만들 수 있는 보드 수).

// [찌리리공, ×2, ×3, 줄·칸마다 공짜 한도, 전체 공짜 한도]
// 한도는 「이 값 이상이면 다시 뽑기」.
export const CONFIGS = [
  [[6,3,1,3,3],[6,0,3,2,2],[6,5,0,3,4],[6,2,2,3,3],[6,4,1,3,4],[6,3,1,3,3],[6,0,3,2,2],[6,5,0,3,4],[6,2,2,3,3],[6,4,1,3,4]],
  [[7,1,3,2,3],[7,6,0,3,4],[7,3,2,2,3],[7,0,4,2,3],[7,5,1,3,4],[7,1,3,2,2],[7,6,0,3,3],[7,3,2,2,2],[7,0,4,2,2],[7,5,1,3,3]],
  [[8,2,3,2,3],[8,7,0,3,4],[8,4,2,3,4],[8,1,4,2,3],[8,6,1,4,3],[8,2,3,2,2],[8,7,0,3,3],[8,4,2,3,3],[8,1,4,2,2],[8,6,1,3,3]],
  [[8,3,3,4,3],[8,0,5,2,3],[10,8,0,4,5],[10,5,2,3,4],[10,2,4,3,4],[8,3,3,3,3],[8,0,5,2,2],[10,8,0,4,4],[10,5,2,3,3],[10,2,4,3,3]],
  [[10,7,1,4,5],[10,4,3,3,4],[10,1,5,3,4],[10,9,0,4,5],[10,6,2,4,5],[10,7,1,4,4],[10,4,3,3,3],[10,1,5,3,3],[10,9,0,4,4],[10,6,2,4,4]],
  [[10,3,4,3,4],[10,0,6,3,4],[10,8,1,4,5],[10,5,3,4,5],[10,2,5,3,4],[10,3,4,3,3],[10,0,6,3,3],[10,8,1,4,4],[10,5,3,4,4],[10,2,5,3,3]],
  [[10,7,2,4,5],[10,4,4,4,5],[13,1,6,3,4],[13,9,1,5,6],[10,6,3,4,5],[10,7,2,4,4],[10,4,4,4,4],[13,1,6,3,3],[13,9,1,5,5],[10,6,3,4,4]],
  [[10,0,7,3,4],[10,8,2,5,6],[10,5,4,4,5],[10,2,6,4,5],[10,7,3,5,6],[10,0,7,3,3],[10,8,2,5,5],[10,5,4,4,4],[10,2,6,4,4],[10,7,3,5,5]],
];

// tools/accept-rate.mjs 결과(구성마다 30만 판)
export const ACCEPT = [[0.6311,0.4718,0.685,0.6309,0.6847,0.6297,0.4725,0.6831,0.6307,0.685],
  [0.5503,0.6415,0.4159,0.5527,0.6413,0.4558,0.5039,0.3497,0.4562,0.5034],
  [0.5207,0.6168,0.7262,0.5209,0.5542,0.4802,0.5555,0.6401,0.48,0.5546],
  [0.6404,0.5206,0.8725,0.7602,0.832,0.6411,0.4796,0.8546,0.7496,0.8131],
  [0.8737,0.7599,0.8317,0.8123,0.8725,0.8549,0.7511,0.8133,0.8026,0.8547],
  [0.7601,0.8317,0.8122,0.8735,0.7603,0.7499,0.8142,0.8048,0.8553,0.7511],
  [0.8134,0.8734,0.8984,0.9513,0.8127,0.8041,0.8552,0.8984,0.9524,0.8033],
  [0.7606,0.9078,0.8135,0.8721,0.9077,0.7495,0.8924,0.8042,0.8547,0.8926]];

export const hintOk = (s, v) => v >= 0 && v <= 5 && s >= 5 - v && s <= 3 * (5 - v);
export const voltsFor = (s) => [0, 1, 2, 3, 4, 5].filter((v) => hintOk(s, v));

const fact = [1];
for (let i = 1; i <= 25; i++) fact[i] = fact[i - 1] * i;
const arrangements = (v, a, b) => fact[25] / (fact[v] * fact[a] * fact[b] * fact[25 - v - a - b]);

// 줄 패턴 전부(4^5)를 (합, 찌리리공)으로 묶어 둔다.
const ROWS = new Map();
for (let k = 0; k < 1024; k++) {
  const c = [k & 3, (k >> 2) & 3, (k >> 4) & 3, (k >> 6) & 3, (k >> 8) & 3];
  const key = c.reduce((a, b) => a + b) * 6 + c.filter((x) => !x).length;
  if (!ROWS.has(key)) ROWS.set(key, []);
  ROWS.get(key).push(c);
}

/** 힌트 검사 — 문제가 있으면 이유 문자열, 없으면 null */
export function checkHints(rows, cols) {
  const sum = (a, i) => a.reduce((t, h) => t + h[i], 0);
  if (![...rows, ...cols].every(([s, v]) => hintOk(s, v))) return 'range';
  if (sum(rows, 0) !== sum(cols, 0)) return 'sum';
  if (sum(rows, 1) !== sum(cols, 1)) return 'volt';
  return null;
}

/**
 * 힌트와 이미 연 칸(known: 25칸, null|0..3)에 맞는 보드를 모두 센다.
 * level 0 은 「모름」(모든 레벨 같은 무게).
 * @returns {{n:number, cells:Uint8Array, w:Float64Array, usedLevel:number|null}} usedLevel null = 어떤 레벨에도 없는 힌트
 */
export function enumerate(rows, cols, level = 0, accept = ACCEPT) {
  const V = rows.reduce((t, h) => t + h[1], 0);
  const total = rows.reduce((t, h) => t + h[0], 0);
  const cand = rows.map(([s, v]) => ROWS.get(s * 6 + v) || []);
  // 경우가 적은 줄부터 놓으면 가지치기가 빠르다. 마지막 줄은 남은 칸 합에서 정해진다.
  const order = [0, 1, 2, 3, 4].sort((a, b) => cand[a].length - cand[b].length);
  const last = order[4];
  const [ls, lv] = rows[last];
  const rs = cols.map((c) => c[0]);
  const rv = cols.map((c) => c[1]);
  let cap = 4096, n = 0, cells = new Uint8Array(cap * 25);
  const cur = new Uint8Array(25);
  const dfs = (d) => {
    if (d === 4) {
      let s = 0, v = 0;
      for (let c = 0; c < 5; c++) {
        const x = rs[c];
        if (rv[c] !== (x === 0 ? 1 : 0) || x > 3 || x < 0) return;
        s += x; v += rv[c];
        cur[last * 5 + c] = x;
      }
      if (s !== ls || v !== lv) return;
      if (n === cap) { cap *= 2; const b = new Uint8Array(cap * 25); b.set(cells); cells = b; }
      cells.set(cur, n++ * 25);
      return;
    }
    const r = order[d], left = 4 - d;
    next: for (const p of cand[r]) {
      for (let c = 0; c < 5; c++) {
        const s = rs[c] - p[c], v = rv[c] - (p[c] === 0 ? 1 : 0), k = left - v;
        if (v < 0 || k < 0 || s < k || s > 3 * k) continue next;
      }
      for (let c = 0; c < 5; c++) { rs[c] -= p[c]; if (!p[c]) rv[c]--; cur[r * 5 + c] = p[c]; }
      dfs(d + 1);
      for (let c = 0; c < 5; c++) { rs[c] += p[c]; if (!p[c]) rv[c]++; }
    }
  };
  dfs(0);

  const free = new Uint8Array(25);
  for (let i = 0; i < 25; i++) free[i] = rows[(i / 5) | 0][1] === 0 || cols[i % 5][1] === 0 ? 1 : 0;
  const weigh = (lv0) => {
    // ×3 개수만 알면 ×2 개수도 정해진다: 합 = (25-V) + n2 + 2·n3
    const byThree = [];
    CONFIGS.forEach((cs, l) => (lv0 === 0 || lv0 === l + 1) && cs.forEach((c, j) => {
      if (c[0] !== V || 25 - V + c[1] + 2 * c[2] !== total) return;
      (byThree[c[2]] ||= []).push([c[3], c[4], 1 / (arrangements(c[0], c[1], c[2]) * accept[l][j])]);
    }));
    const w = new Float64Array(n);
    let any = false;
    for (let b = 0; b < n; b++) {
      const o = b * 25;
      let n3 = 0, f = 0, most = 0;
      const fr = [0, 0, 0, 0, 0], fc = [0, 0, 0, 0, 0];
      for (let i = 0; i < 25; i++) {
        const x = cells[o + i];
        if (x === 3) n3++;
        if (x > 1 && free[i]) { f++; most = Math.max(most, ++fr[(i / 5) | 0], ++fc[i % 5]); }
      }
      for (const [per, all, p] of byThree[n3] || []) if (f < all && most < per) { w[b] += p; any = true; }
    }
    return any ? w : null;
  };
  let usedLevel = level, w = weigh(level);
  if (!w && level) { usedLevel = 0; w = weigh(0); }
  if (!w) { usedLevel = null; w = new Float64Array(n).fill(1); }
  // 게임이 만들 수 없는 보드는 버린다
  let m = 0;
  for (let b = 0; b < n; b++) if (w[b] > 0) {
    if (m !== b) { cells.copyWithin(m * 25, b * 25, b * 25 + 25); w[m] = w[b]; }
    m++;
  }
  return { n: m, cells: cells.slice(0, m * 25), w: w.slice(0, m), usedLevel };
}


const EXACT_BOARDS = 600;
const EXACT_NODES = 30000;

/**
 * 끝까지 갔을 때 클리어할 확률이 가장 높은 순서를 완전 탐색한다.
 * 찌리리공 확률 0 인 칸은 공짜 정보라 늘 먼저 모두 연다. 너무 크면 null.
 */
function exact(cells, w, idx, opened) {
  let nodes = 0;
  const memo = new Map();
  const over = Symbol();
  // S 안에서 이길 무게(확률 × 전체 무게)
  const value = (S, open) => {
    // 배수 카드를 다 연 보드는 그 자리에서 클리어로 끝난다
    let won = 0, live = [];
    for (const b of S) {
      let done = true;
      for (let i = 0; i < 25 && done; i++) if (cells[b * 25 + i] > 1 && !((open >> i) & 1)) done = false;
      if (done) won += w[b]; else live.push(b);
    }
    if (!live.length) return won;
    if (live.length === 1) return won + w[live[0]];
    const key = open + ':' + live.join();
    let v = memo.get(key);
    if (v === undefined) { v = pick(live, open).value; memo.set(key, v); }
    return won + v;
  };
  const split = (S, i, open) => {
    const g = [[], [], [], []];
    for (const b of S) g[cells[b * 25 + i]].push(b);
    let v = 0;
    for (let x = 1; x < 4; x++) if (g[x].length) v += value(g[x], open | (1 << i));
    return v;
  };
  const pick = (S, open) => {
    if (++nodes > EXACT_NODES) throw over;
    let tot = 0;
    for (const b of S) tot += w[b];
    const cand = [];
    for (let i = 0; i < 25; i++) {
      if ((open >> i) & 1) continue;
      let dead = 0, first = cells[S[0] * 25 + i], same = true;
      for (const b of S) { const x = cells[b * 25 + i]; if (!x) dead += w[b]; if (x !== first) same = false; }
      if (same && first < 2) continue; // 정해진 1·찌리리공은 열 필요가 없다
      if (!dead) return { value: split(S, i, open), tile: i };
      cand.push([dead, i]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    let best = -1, tile = -1;
    for (const [dead, i] of cand) {
      if (tot - dead <= best + tot * 1e-9) break;
      const v = split(S, i, open);
      if (v > best + tot * 1e-9) { best = v; tile = i; }
    }
    return { value: best, tile };
  };
  try {
    const r = pick(idx, opened);
    // 이 칸부터 열고 나머지를 최선으로 둘 때의 값 — 추천 칸과 견주는 데 쓴다
    r.from = (i) => { nodes = 0; try { return split(idx, i, opened); } catch (e) { if (e === over) return null; throw e; } };
    return r;
  } catch (e) { if (e === over) return null; throw e; }
}

/**
 * 지금 판을 분석한다.
 * @param set enumerate() 결과
 * @param known 25칸, null=안 엶, 0..3=연 값
 * @param search 클리어 확률까지 완전 탐색할지
 */
export function analyze(set, known, search = true) {
  const { cells, w } = set;
  const fit = [];
  next: for (let b = 0; b < set.n; b++) {
    for (let i = 0; i < 25; i++) if (known[i] != null && cells[b * 25 + i] !== known[i]) continue next;
    fit.push(b);
  }
  const unfinished = fit.filter((b) => { for (let i = 0; i < 25; i++) if (cells[b * 25 + i] > 1 && known[i] == null) return true; return false; });
  const out = { boards: fit.length, p: [], state: 'play', maybeDone: false, best: -1, safe: [], clearProb: null, clearTile: -1, bestProb: null };
  if (!fit.length) return { ...out, state: 'impossible' };
  if (known.includes(0)) return { ...out, state: 'lost' };
  if (!unfinished.length) return { ...out, state: 'won' };
  out.maybeDone = unfinished.length < fit.length;
  // 게임은 배수 카드를 다 열면 스스로 끝난다 → 아직 하는 중이면 「다 연」 보드는 아니다
  let tot = 0;
  const p = Array.from({ length: 25 }, () => [0, 0, 0, 0]);
  for (const b of unfinished) { tot += w[b]; for (let i = 0; i < 25; i++) p[i][cells[b * 25 + i]] += w[b]; }
  for (const q of p) for (let x = 0; x < 4; x++) q[x] /= tot;
  // 부동소수 오차 없이 「확실」을 가린다
  for (let i = 0; i < 25; i++) for (let x = 0; x < 4; x++) if (p[i][x] > 1 - 1e-9) p[i] = [0, 1, 2, 3].map((y) => (y === x ? 1 : 0));
  out.p = p;
  out.boards = unfinished.length;

  const hidden = [...Array(25).keys()].filter((i) => known[i] == null);
  out.safe = hidden.filter((i) => p[i][0] === 0 && p[i][1] < 1);
  let mask = 0;
  hidden.forEach((i) => { mask |= 1 << i; });
  const ex = search && unfinished.length <= EXACT_BOARDS ? exact(cells, w, unfinished, ~mask & 0x1ffffff) : null;
  if (ex) { out.clearProb = ex.value / tot; out.clearTile = ex.tile; }

  const gain = (i) => p[i][2] + p[i][3];
  const useful = hidden.filter((i) => gain(i) > 0);
  // 1순위: 찌리리공 확률이 가장 낮은 칸. 같으면 클리어 확률이 가장 높은 칸 → 배수일 가능성이 큰 칸.
  useful.sort((a, b) => {
    const d = p[a][0] - p[b][0];
    if (Math.abs(d) > 1e-9) return d;
    if (a === ex?.tile) return -1;
    if (b === ex?.tile) return 1;
    return gain(b) - gain(a) || a - b;
  });
  out.best = useful[0];
  if (ex) { const v = ex.tile === out.best ? ex.value : ex.from(out.best); out.bestProb = v === null ? null : v / tot; }
  return out;
}

/** 다음 판 레벨 — 게임 원본 CalcNextLevel 과 같은 규칙. history: 최근 판 [{won, lost, flipped}] (마지막이 방금 판) */
export function nextLevel(level, history) {
  const last = history[history.length - 1];
  if (last.won && level === 8) return 8;
  const five = history.slice(-5);
  if (level >= 5 && five.length === 5 && five.every((r) => !r.lost && r.flipped >= 8)) return 8;
  if (last.won) return Math.min(level + 1, 7);
  return Math.max(1, Math.min(level, 7, last.flipped));
}
