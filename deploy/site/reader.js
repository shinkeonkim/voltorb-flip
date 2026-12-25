// 카메라 영상에서 찌리리공 뒤집기 하단 화면을 읽는다 — DOM 의존 없음, 외부 라이브러리 없음.
//
// 좌표계: DS 하단 화면 픽셀(256×192). 보드는 그중 왼쪽 200×192.
//  1) 자세 찾기: 보드의 틀·연결선·힌트 상자 색 배치를 본떠 그린 기준 그림과 가장 닮은 사각형을 찾는다.
//  2) 숫자 읽기: 찾은 사각형을 펴서 자리마다 숫자 모양과 맞춰 본다.
//  3) 확정: 여러 프레임의 점수를 더하고, 「줄 합 = 칸 합」을 만족하는 조합만 받는다.
import { hintOk, enumerate } from './solver.js';
import { SCALE, WEIGHTS } from './digits.js';

export const W = 200, H = 192;
const RGB = {
  bg: [41, 164, 106], light: [213, 238, 230], dark: [41, 41, 41],
  lines: [[230, 115, 82], [65, 172, 65], [238, 164, 57], [49, 148, 255], [197, 98, 230]],
};
export const GLYPHS = [
  '3c7e666666667e3c', '1838381818183c3c', '3c7e660e1c387e7e', '3c7e661e1e667e3c', '606c6c6c7e7e0c0c',
  '7e7e607c06667e3c', '3c7e607c7e667e3c', '7e7e660e0c1c1818', '3c7e667e7e667e3c', '3c7e667e3e067e3c',
].map((h) => Array.from({ length: 64 }, (_, i) => (parseInt(h.substr((i >> 3) * 2, 2), 16) >> (7 - (i & 7))) & 1));

// ── 기준 그림 ─────────────────────────────────────────────
const tpl = new Float32Array(W * H * 3), use = new Uint8Array(W * H);
{
  const box = (x0, y0, x1, y1, c, u = 1) => {
    for (let y = y0; y < Math.min(y1, H); y++) for (let x = x0; x < Math.min(x1, W); x++) { tpl.set(c, (y * W + x) * 3); use[y * W + x] = u; }
  };
  box(4, 4, W, H, RGB.bg);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    const x = c * 32, y = r * 32;
    box(x + 32, y + 16, x + 40, y + 24, RGB.light); box(x + 33, y + 18, x + 39, y + 22, RGB.lines[r]);
    box(x + 16, y + 32, x + 24, y + 40, RGB.light); box(x + 18, y + 33, x + 22, y + 39, RGB.lines[c]);
  }
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    box(c * 32 + 6, r * 32 + 6, c * 32 + 34, r * 32 + 34, RGB.light);
    box(c * 32 + 8, r * 32 + 8, c * 32 + 32, r * 32 + 32, RGB.dark, 0); // 카드 속은 판마다 다르니 자세 찾기에 안 쓴다
  }
  const hint = (x, y, col) => {
    box(x - 2, y - 2, x + 26, y + 26, RGB.light);
    box(x, y, x + 24, y + 8, col); box(x, y + 10, x + 24, y + 24, col);
    box(x + 8, y, x + 24, y + 8, col, 0); box(x, y + 10, x + 24, y + 24, col, 0);
    box(x, y, x + 8, y + 8, col); box(x + 15, y + 10, x + 17, y + 24, col);
  };
  for (let i = 0; i < 5; i++) { hint(168, 8 + i * 32, RGB.lines[i]); hint(8 + i * 32, 168, RGB.lines[i]); }
}
const ycc = (r, g, b) => [0.3 * r + 0.59 * g + 0.11 * b, r - g, b - g];
/** 간격 step·평균 반경 rad 로 기준 표본을 만든다 (채널마다 평균 0·길이 1) */
function samples(step, rad) {
  const pts = [], ch = [[], [], []];
  for (let y = 5; y < H - 1; y += step) for (let x = 5; x < 196; x += step) {
    let n = 0, m = 0, r = 0, g = 0, b = 0;
    for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
      const X = Math.round(x + i), Y = Math.round(y + j);
      if (X < 4 || Y < 4 || X >= W || Y >= H) continue;
      n++;
      const o = Y * W + X;
      if (use[o]) { m++; r += tpl[o * 3]; g += tpl[o * 3 + 1]; b += tpl[o * 3 + 2]; }
    }
    if (m < n * 0.6) continue;
    pts.push(x + 0.5, y + 0.5);
    ycc(r / m, g / m, b / m).forEach((v, k) => ch[k].push(v));
  }
  return { n: pts.length / 2, pts: Float32Array.from(pts), ch: ch.map(unit) };
}
function unit(a) {
  let m = 0, s = 0;
  for (const v of a) m += v;
  m /= a.length;
  for (const v of a) s += (v - m) ** 2;
  s = Math.sqrt(s) || 1;
  return Float32Array.from(a, (v) => (v - m) / s);
}
const COARSE = samples(9, 5), MID = samples(5, 2), FINE = samples(3, 1);

// ── 영상 ─────────────────────────────────────────────────
/** RGBA → {w,h,scale,d: Float32(Y, R-G, B-G)} , f 배 줄이기(상자 평균) */
function shrink(img, f) {
  const w = Math.floor(img.width / f), h = Math.floor(img.height / f), d = new Float32Array(w * h * 3), s = img.data, k = 1 / (f * f);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const o = ((y * f + j) * img.width + x * f + i) * 4; r += s[o]; g += s[o + 1]; b += s[o + 2]; }
    const o = (y * w + x) * 3;
    d[o] = (0.3 * r + 0.59 * g + 0.11 * b) * k; d[o + 1] = (r - g) * k; d[o + 2] = (b - g) * k;
  }
  return { w, h, f, d };
}
const px = new Float32Array(3);
function at(im, X, Y) {
  let x = X / im.f - 0.5, y = Y / im.f - 0.5;
  x = x < 0 ? 0 : x > im.w - 1.001 ? im.w - 1.001 : x; y = y < 0 ? 0 : y > im.h - 1.001 ? im.h - 1.001 : y;
  const x0 = x | 0, y0 = y | 0, a = x - x0, b = y - y0, o = (y0 * im.w + x0) * 3, q = o + im.w * 3, d = im.d;
  const A = (1 - a) * (1 - b), B = a * (1 - b), C = (1 - a) * b, D = a * b;
  px[0] = d[o] * A + d[o + 3] * B + d[q] * C + d[q + 3] * D;
  px[1] = d[o + 1] * A + d[o + 4] * B + d[q + 1] * C + d[q + 4] * D;
  px[2] = d[o + 2] * A + d[o + 5] * B + d[q + 2] * C + d[q + 5] * D;
  return px;
}
/** 네 꼭짓점(왼위·오위·오아래·왼아래) → DS 좌표에서 영상 좌표로 가는 변환 */
export function warp(q) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, bx = x3 - x2, ay = y1 - y2, by = y3 - y2;
  const D = ax * by - bx * ay, g = (sx * by - bx * sy) / D, h = (ax * sy - sx * ay) / D;
  return [(x1 - x0 + g * x1) / W, (x3 - x0 + h * x3) / H, x0, (y1 - y0 + g * y1) / W, (y3 - y0 + h * y3) / H, y0, g / W, h / H];
}
export const project = (m, x, y) => { const z = 1 / (m[6] * x + m[7] * y + 1); return [(m[0] * x + m[1] * y + m[2]) * z, (m[3] * x + m[4] * y + m[5]) * z]; };

function score(im, T, q) {
  const m = warp(q), n = T.n, p = T.pts;
  let a0 = 0, a1 = 0, a2 = 0, s0 = 0, s1 = 0, s2 = 0, d0 = 0, d1 = 0, d2 = 0;
  const [t0, t1, t2] = T.ch, W0 = im.w * im.f, H0 = im.h * im.f;
  let out = 0;
  for (let i = 0; i < n; i++) {
    const x = p[2 * i], y = p[2 * i + 1], z = 1 / (m[6] * x + m[7] * y + 1), X = (m[0] * x + m[1] * y + m[2]) * z, Y = (m[3] * x + m[4] * y + m[5]) * z;
    if (X < 0 || Y < 0 || X > W0 || Y > H0) out++;
    at(im, X, Y);
    const u = px[0], v = px[1], w = px[2];
    a0 += u; a1 += v; a2 += w; s0 += u * u; s1 += v * v; s2 += w * w; d0 += u * t0[i]; d1 += v * t1[i]; d2 += w * t2[i];
  }
  const r = (a, s, d) => d / Math.sqrt(Math.max(s - (a * a) / n, n * 4));
  return (r(a0, s0, d0) + r(a1, s1, d1) + r(a2, s2, d2)) / 3 - (out / n) * 0.5;
}
function refine(im, T, q, s, steps) {
  let best = s ?? score(im, T, q), cur = q;
  const moves = [
    [1, 0, 1, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 1, 0, 1], // 옮기기
    [-1, -1, 1, -1, 1, 1, -1, 1], [1, -1, 1, 1, -1, 1, -1, -1], // 키우기·돌리기
    [-1, 0, 1, 0, 1, 0, -1, 0], [0, -1, 0, -1, 0, 1, 0, 1],
    [1, 0, 1, 0, -1, 0, -1, 0], [0, 1, 0, -1, 0, -1, 0, 1],
    [1, 0, -1, 0, 1, 0, -1, 0], [0, 1, 0, -1, 0, 1, 0, -1],
  ];
  for (const st of steps) for (let it = 0; it < 6; it++) {
    let moved = false;
    for (const mv of moves) for (const sg of [st, -st]) {
      const t = cur.map((v, i) => v + mv[i] * sg), v = score(im, T, t);
      if (v > best + 1e-5) { best = v; cur = t; moved = true; break; }
    }
    if (!moved) break;
  }
  return [cur, best];
}
const rect = (cx, cy, w, rot) => {
  const h = (w * H) / W, c = Math.cos(rot), s = Math.sin(rot);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [cx + (a * w * c - b * h * s) / 2, cy + (a * w * s + b * h * c) / 2]);
};

/** 정사각 영상에서 보드를 찾는다. prev = 직전 자세(있으면 그 근처부터) */
export function locate(img, prev) {
  const S = img.width, big = Math.max(1, Math.round(S / 80)), mid = Math.max(1, Math.round(S / 210));
  const im2 = shrink(img, mid);
  const u = S / 256;
  if (prev) {
    const [q, s] = refine(im2, MID, prev, null, [3 * u, 1.2 * u, 0.5 * u]);
    if (s > 0.55) { const [q2, s2] = refine(im2, FINE, q, null, [0.7 * u, 0.3 * u]); return { q: q2, score: s2 }; }
  }
  const im3 = shrink(img, big), tops = [];
  for (const k of [0.5, 0.57, 0.65, 0.73, 0.82, 0.92]) for (const rot of [-0.1, 0, 0.1]) {
    const w = S * k, room = Math.min(0.24, (1 - k) / 2 + 0.06), st = 0.035;
    let top = null, ts = -1;
    for (let dy = -room; dy <= room; dy += st) for (let dx = -room; dx <= room; dx += st) {
      const q = rect(S / 2 + dx * S, S / 2 + dy * S, w, rot), s = score(im3, COARSE, q);
      if (s > ts) { ts = s; top = q; }
    }
    tops.push([top, ts]);
  }
  // 크기·기울기마다 하나씩 남겨 다듬는다 — 비슷한 후보만 남아 엉뚱한 자세에 갇히지 않게
  const mids = tops.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([q, s]) => refine(im3, COARSE, q, s, [6 * u, 3 * u, 1.5 * u])).sort((a, b) => b[1] - a[1]);
  const best = mids.slice(0, 3).map(([q]) => refine(im2, MID, q, null, [4 * u, 2 * u, 1 * u])).sort((a, b) => b[1] - a[1])[0];
  const [q, s] = refine(im2, FINE, best[0], null, [2 * u, 1 * u, 0.4 * u]);
  return { q, score: s };
}

// ── 숫자 ─────────────────────────────────────────────────
// 숫자 하나(8×8px)를 가운데 두고 16×16 점(0.75px 간격)을 떠서 작은 신경망(256→64→10)으로 가른다.
const net = (() => {
  const raw = Uint8Array.from(atob(WEIGHTS), (c) => c.charCodeAt(0)), a = new Int8Array(raw.buffer);
  let o = 0;
  return [256 * 64, 64, 64 * 10, 10].map((n, i) => Float32Array.from(a.subarray(o, (o += n)), (v) => v * SCALE[i]));
})();
/** (cx,cy) = 숫자 가운데 → 0~9 로그 확률 */
function digit(im, m, cx, cy) {
  const x = new Float32Array(256);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const [X, Y] = project(m, cx + (i - 7.5) * 0.75, cy + (j - 7.5) * 0.75); x[j * 16 + i] = at(im, X, Y)[0]; }
  const u = unit(x), h = new Float32Array(64), z = [], [A, a, B, b] = net;
  for (let k = 0; k < 64; k++) { let s = a[k]; for (let i = 0; i < 256; i++) s += A[k * 256 + i] * u[i] * 16; h[k] = s > 0 ? s : 0; }
  for (let k = 0; k < 10; k++) { let s = b[k]; for (let i = 0; i < 64; i++) s += B[k * 64 + i] * h[i]; z.push(s); }
  return z;
}
const logp = (z) => { const t = Math.max(...z), l = t + Math.log(z.reduce((s, v) => s + Math.exp(v - t), 0)); return z.map((v) => Math.max(v - l, -7)); };
const blur = (a, n) => { // 3×3 이항 필터 두 번 — 카메라 초점 흐림과 비슷하게
  for (let k = 0; k < 2; k++) {
    const b = a.slice(), g = (x, y) => b[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = (g(x - 1, y - 1) + g(x + 1, y - 1) + g(x - 1, y + 1) + g(x + 1, y + 1) + 2 * (g(x, y - 1) + g(x, y + 1) + g(x - 1, y) + g(x + 1, y)) + 4 * g(x, y)) / 16;
  }
  return unit(a);
};
// 카드 숫자: 어두운 글자 + 흰 테두리 + 갈색 바탕 (12×12px)
const M = 24;
const CARD = [null, 1, 2, 3].map((d) => blur(Float32Array.from({ length: M * M }, (_, i) => {
  const x = ((i % M) >> 1) - 2, y = ((i / M) >> 1) - 2;
  if (d === null) { // 찌리리공: 흰 테 → 검은 테 → 위는 빨강, 아래는 흰색
    const r = Math.hypot(x - 3.5, y - 3.5); // 가운데 12px 만 보인다
    return r > 7 ? 0.3 : y < 4 ? (y >= 1 && y <= 3 && Math.abs(Math.abs(x - 3.5) - 2.5) < 1.2 ? 0.45 : 0.55) : y > 5 ? 0.95 : 0.8;
  }
  const g = (a, b) => a >= 0 && b >= 0 && a < 8 && b < 8 && GLYPHS[d][b * 8 + a];
  if (g(x, y)) return 0.25;
  for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) if (g(x + k, y + j)) return 1;
  return 0.6;
}), M));

function patch(im, m, x0, y0, n, k = 0) {
  const a = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [X, Y] = project(m, x0 + x / 2 + 0.25, y0 + y / 2 + 0.25); a[y * n + x] = at(im, X, Y)[k]; }
  return a;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const SHIFT = [-1, -0.5, 0, 0.5, 1];
function match(im, m, x, y, n, set) {
  const best = set.map(() => -1);
  for (const dy of SHIFT) for (const dx of SHIFT) {
    const p = unit(patch(im, m, x + dx, y + dy, n));
    set.forEach((t, d) => { const s = dot(p, t) - 0.02 * (Math.abs(dx) + Math.abs(dy)); if (s > best[d]) best[d] = s; });
  }
  return best;
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

/** 자세가 정해진 영상에서 힌트 숫자 점수와 카드 상태를 읽는다 */
export function read(img, q) {
  const im = shrink(img, 1), m = warp(q), hints = [];
  for (let i = 0; i < 10; i++) {
    const x = i < 5 ? 168 : 8 + (i - 5) * 32, y = i < 5 ? 8 + i * 32 : 168;
    hints.push([logp(digit(im, m, x + 12, y + 4).slice(0, 2)), logp(digit(im, m, x + 20, y + 4)), logp(digit(im, m, x + 20, y + 17).slice(0, 6))]);
  }
  const cards = [];
  for (let i = 0; i < 25; i++) {
    const x = (i % 5) * 32 + 8, y = ((i / 5) | 0) * 32 + 8;
    // 카드 바탕(숫자 옆)과 카드 틀(밝은 민트)의 붉은 정도를 견준다 — 조명 색이 치우쳐도 통한다
    const face = [3, 20].flatMap((dx) => [5, 12, 18].map((dy) => at(im, ...project(m, x + dx + 0.5, y + dy))[1]));
    const frame = [4, 12, 20].flatMap((d) => [at(im, ...project(m, x + d, y - 1))[1], at(im, ...project(m, x + d, y + 25))[1]]);
    const red = mean(face) - mean(frame);
    if (red < 12) { cards.push({ v: null, s: 1 }); continue; }
    // 찌리리공은 가운데 위쪽이 짙은 빨강, 숫자는 무채색
    const core = mean([-3, 0, 3].flatMap((d) => [7, 9].map((dy) => at(im, ...project(m, x + 12 + d, y + dy))[1])));
    const [bomb, ...s] = match(im, m, x + 6, y + 6, M, CARD), k = s.indexOf(Math.max(...s));
    if ((core - mean(face)) / red - 0.12 + bomb - s[k] > 0) { cards.push({ v: 0, s: 1 }); continue; }
    cards.push({ v: k + 1, s: s[k] });
  }
  return { hints, cards };
}

/** 숫자 점수 → 「줄 합 = 칸 합, 줄 찌리리공 = 칸 찌리리공」을 만족하는 가장 그럴듯한 힌트 */
export function decode(hints) {
  const cand = hints.map(([t, o, v]) => {
    const a = [];
    for (let s = 0; s <= 15; s++) for (let k = 0; k <= 5; k++) if (hintOk(s, k)) a.push([s, k, t[(s / 10) | 0] + o[s % 10] + v[k]]);
    return a.sort((x, y) => y[2] - x[2]).slice(0, 8);
  });
  let st = new Map([[0, [0, []]]]);
  cand.forEach((c, i) => {
    const nx = new Map(), sg = i < 5 ? 1 : -1;
    for (const [key, [sc, path]] of st) for (const [s, k, p] of c) {
      const nk = key + sg * (s * 100 + k), old = nx.get(nk);
      if (!old || old[0] < sc + p) nx.set(nk, [sc + p, [...path, [s, k]]]);
    }
    st = nx;
  });
  const hit = st.get(0);
  if (!hit) return null;
  const h = hit[1];
  let fixed = 0;
  h.forEach(([s, k], i) => { if (cand[i][0][0] !== s || cand[i][0][1] !== k) fixed++; });
  return { rows: h.slice(0, 5), cols: h.slice(5), avg: hit[0] / 30, fixed };
}

/** 프레임을 이어서 받아 확정까지 관리한다 */
export function createReader() {
  let q = null, sum = null, n = 0, last = '', same = 0, lost = 0, stuck = 0;
  let runs = Array.from({ length: 25 }, () => [undefined, 0]);
  const clearHints = () => { sum = null; n = 0; last = ''; same = 0; };
  return {
    reset() { q = null; clearHints(); runs = runs.map(() => [undefined, 0]); },
    /** @returns {{found, q, score, hints:null|{rows,cols}, progress:0..1, cards:(undefined|null|0|1|2|3)[]}} cards 의 undefined = 아직 확실하지 않음 */
    frame(img) {
      const pose = locate(img, q);
      if (pose.score < 0.6) {
        q = null;
        if (++lost > 3) { clearHints(); runs = runs.map(() => [undefined, 0]); }
        return { found: false, q: pose.q, score: pose.score, hints: null, progress: 0, cards: [] };
      }
      lost = 0; q = pose.q;
      const r = read(img, q), now = decode(r.hints);
      // 새 판으로 바뀌면(이 프레임만 봐도 확실히 다른 힌트) 쌓은 점수를 버린다
      const key1 = now && now.fixed === 0 && now.avg > -0.25 ? JSON.stringify([now.rows, now.cols]) : '';
      if (last && key1 && key1 !== last) { clearHints(); runs = runs.map(() => [undefined, 0]); }
      sum = sum ? sum.map((h, i) => h.map((a, j) => a.map((v, k) => v * 0.8 + r.hints[i][j][k]))) : r.hints;
      n = n * 0.8 + 1;
      const d = decode(sum.map((h) => h.map((a) => a.map((v) => v / n))));
      const key = d ? JSON.stringify([d.rows, d.cols]) : '';
      same = key && key === last ? same + 1 : key ? 1 : 0;
      last = key;
      const ok = d && pose.score > 0.7 && d.avg > -0.5 && d.fixed <= 1 && same >= 3 && enumerate(d.rows, d.cols, 0).usedLevel !== null;
      // 자세가 어긋난 채 따라가고 있으면 숫자가 계속 안 읽힌다 → 처음부터 다시 찾는다
      if (ok) stuck = 0; else if (++stuck >= 10) { stuck = 0; q = null; }
      r.cards.forEach((c, i) => { const v = c.s > 0.55 ? c.v : undefined; runs[i] = runs[i][0] === v ? [v, runs[i][1] + 1] : [v, 1]; });
      return {
        found: true, q: pose.q, score: pose.score, avg: d?.avg, fixed: d?.fixed,
        hints: ok ? { rows: d.rows, cols: d.cols } : null, progress: Math.min(1, same / 3),
        cards: runs.map(([v, k]) => (k >= 3 ? v : undefined)),
      };
    },
  };
}
