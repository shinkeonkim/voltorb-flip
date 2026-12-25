import { analyze, checkHints, enumerate, hintOk, nextLevel, voltsFor } from './solver.js';
import { GLYPHS } from './reader.js';
import { createCamera, readPhoto } from './camera.js';

const $ = (id) => document.getElementById(id);
const blank = () => ({ hints: Array.from({ length: 10 }, () => [null, null]), known: Array(25).fill(null) });
const KEY = 'voltorb-flip/1';
let S = { ...blank(), level: 0, history: [] };
let undo = [];
let focus = { hint: 0, part: 0 }; // {hint, part} 또는 {tile}
let typed = ''; // 키보드로 치는 중인 두 자리 합의 첫 글자
let A = null; // 분석 결과
let set = null, setKey = '';

try {
  const v = JSON.parse(localStorage.getItem(KEY));
  if (v?.hints?.length === 10 && v.known?.length === 25 && Array.isArray(v.history)) S = v;
} catch { /* 저장된 것이 없거나 깨졌으면 새로 시작 */ }

// ── 그림 ─────────────────────────────────────────────────
const digits = (text) => {
  let d = '';
  [...text].forEach((c, k) => GLYPHS[+c].forEach((on, i) => { if (on) d += `M${k * 8 + (i & 7)} ${i >> 3}h1v1h-1z`; }));
  return `<svg viewBox="0 0 ${text.length * 8} 8" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
};
const BALL = '<svg class="ball" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#fff"/><path d="M1.5 13a10.5 10.5 0 0 1 21 0z" fill="#d9492f"/><circle cx="12" cy="12" r="10.5" fill="none" stroke="#26332f" stroke-width="2"/><path d="M5 6.5l5 3-3.5 1.8zM19 6.5l-5 3 3.5 1.8z" fill="#26332f"/></svg>';

// ── 상태 ─────────────────────────────────────────────────
const hintsDone = () => S.hints.every(([s, v]) => s !== null && v !== null);
const save = () => { undo.push(JSON.stringify([S, focus])); if (undo.length > 100) undo.shift(); };
const firstEmpty = () => { const i = S.hints.findIndex(([s, v]) => s === null || v === null); return i < 0 ? null : { hint: i, part: S.hints[i][0] === null ? 0 : 1 }; };
const problem = () => (hintsDone() ? checkHints(S.hints.slice(0, 5), S.hints.slice(5)) : 'empty');

function compute() {
  A = null;
  if (problem()) return;
  const key = JSON.stringify([S.hints, S.level]);
  if (key !== setKey) { set = enumerate(S.hints.slice(0, 5), S.hints.slice(5), S.level); setKey = key; }
  A = analyze(set, S.known);
}
/** 할 일이 있는 다음 자리로 초점을 옮긴다 */
function advance() {
  typed = '';
  compute();
  focus = firstEmpty() || (A?.state === 'play' ? { tile: A.best } : A || problem() ? {} : {});
}
function setHint(i, part, value, auto) {
  save();
  const h = S.hints[i];
  h[part] = value;
  if (part === 0) {
    if (h[1] !== null && !hintOk(value, h[1])) h[1] = null;
    const only = voltsFor(value);
    if (h[1] === null && only.length === 1 && auto) h[1] = only[0];
    if (h[1] === null) { typed = ''; focus = { hint: i, part: 1 }; compute(); return render(); }
  }
  advance(); render();
}
function setTile(i, value) {
  save();
  S.known[i] = value;
  advance();
  if (value === null) focus = { tile: i };
  render();
}
function finish() {
  const flipped = S.known.filter((v) => v > 0).length, lost = S.known.includes(0);
  if (flipped || lost) {
    S.history = [...S.history, { won: !lost && (S.cleared || A?.state === 'won'), lost, flipped }].slice(-5);
    if (S.level) S.level = nextLevel(S.level, S.history);
  }
  Object.assign(S, blank(), { cleared: false });
}
function newRound() { save(); finish(); advance(); render(); }
function goBack() {
  if (typed) { typed = ''; return render(); }
  const last = undo.pop();
  if (!last) return;
  [S, focus] = JSON.parse(last);
  typed = ''; compute();
  if (focus.hint !== undefined && !problem()) advance(); // 고치기 전으로 돌아왔으면 바로 이어서 한다
  render();
}

// ── 화면 ─────────────────────────────────────────────────
const tiles = [], hintEls = [];
const board = $('board');
for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
  if (r < 5 && c < 5) {
    const b = document.createElement('button'), i = r * 5 + c;
    b.type = 'button'; b.style.setProperty('--row', `var(--l${r})`); b.style.setProperty('--col', `var(--l${c})`);
    b.addEventListener('click', () => { if (A && A.state !== 'impossible' || S.known[i] !== null) { focus = { tile: i }; typed = ''; render(); } });
    tiles.push(b); board.append(b);
  } else if (r === 5 && c === 5) {
    const d = document.createElement('div'); d.className = 'corner'; d.id = 'corner'; board.append(d);
  } else {
    const d = document.createElement('div'), i = r < 5 ? r : 5 + c;
    d.style.setProperty('--line', `var(--l${i % 5})`);
    for (const part of [0, 1]) {
      const b = document.createElement('button'); b.type = 'button';
      b.addEventListener('click', () => { focus = { hint: i, part }; typed = ''; render(); });
      d.append(b);
    }
    hintEls[i] = d; board.append(d);
  }
}
const pct = (p) => (p === 0 ? '0%' : p < 0.01 ? '<1%' : p > 0.99 && p < 1 ? '99%' : Math.round(p * 100) + '%');
const where = (i) => `${(i / 5 | 0) + 1}번째 줄, 왼쪽에서 ${i % 5 + 1}번째`;
const hintName = (i) => (i < 5 ? `${i + 1}번째 줄` : `${i - 4}번째 칸`);

function render() {
  const bad = problem();
  hintEls.forEach((d, i) => {
    d.className = 'hint' + (bad === 'sum' || bad === 'volt' ? ' wrong' : '');
    [...d.children].forEach((b, part) => {
      const v = S.hints[i][part], sel = focus.hint === i && focus.part === part;
      b.className = sel ? 'sel' : '';
      const shown = sel && typed ? typed : v === null ? '' : part ? String(v) : String(v).padStart(2, '0');
      b.innerHTML = (part ? BALL : '') + (shown ? digits(shown) : '<span class="empty"></span>');
      b.setAttribute('aria-label', `${hintName(i)} ${part ? '찌리리공 수' : '합'} ${v ?? '비어 있음'}`);
    });
  });
  const play = A?.state === 'play';
  tiles.forEach((b, i) => {
    const v = S.known[i];
    let cls = 'tile', html = '', label = where(i);
    b.style.removeProperty('--p');
    if (v !== null) { cls += v ? ' open' : ' bomb'; html = v ? digits(String(v)) : BALL; label += v ? `, ${v} 열림` : ', 찌리리공'; } else if (play) {
      const p = A.p[i], can = [1, 2, 3].filter((x) => p[x] > 0);
      const only = can.length === 1 && !p[0];
      if (i === A.best) cls += ' best'; else if (p[2] + p[3] === 0) cls += ' idle'; else if (!p[0]) cls += ' safe'; else { cls += ' risk'; b.style.setProperty('--p', Math.min(1, p[0] * 1.3)); }
      html = `<b>${pct(p[0])}</b><small>${can.join('') || '&nbsp;'}</small>`;
      if (i === A.clearTile && better()) html += '<span class="alt"></span>';
      label += `, 찌리리공 확률 ${pct(p[0])}, ${only ? can[0] + ' 확정' : '가능한 숫자 ' + (can.join(' ') || '없음')}${i === A.best ? ', 추천' : ''}`;
    }
    if (focus.tile === i) cls += ' sel';
    b.className = cls; b.innerHTML = html; b.setAttribute('aria-label', label);
  });
  $('corner').innerHTML = play && A.clearProb !== null ? `클리어<b>${pct(A.clearProb)}</b>` : '';
  $('level').value = S.level;
  $('undo').disabled = !undo.length;
  $('open-known').disabled = !(play && sure().length);
  renderStatus(bad); renderPad();
  camera.draw();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 사생활 보호 모드 */ }
}
// 위험은 더 크지만 끝까지 갔을 때 클리어할 확률이 1%p 넘게 높은 칸이 따로 있을 때만 알린다
const better = () => A.clearTile !== A.best && A.bestProb !== null && A.clearProb - A.bestProb > 0.01;
const sure = () => A.p.flatMap((p, i) => (S.known[i] === null && (p[2] === 1 || p[3] === 1) ? [[i, p[3] === 1 ? 3 : 2]] : []));

function renderStatus(bad) {
  let head = '', sub = '', warn = false;
  const T = (a, k) => a.reduce((t, h) => t + h[k], 0), R = S.hints.slice(0, 5), C = S.hints.slice(5);
  if (focus.hint !== undefined && bad === 'empty') {
    head = `${hintName(focus.hint)} ${focus.part ? '찌리리공 수' : '숫자 합'}`;
    sub = focus.hint < 5 ? '오른쪽 힌트를 위에서부터 누르세요.' : '아래쪽 힌트를 왼쪽부터 누르세요.';
  } else if (bad === 'sum' || bad === 'volt') {
    const k = bad === 'sum' ? 0 : 1; warn = true;
    head = k ? '찌리리공 수가 맞지 않습니다' : '숫자 합이 맞지 않습니다';
    sub = `오른쪽 힌트는 모두 ${T(R, k)}, 아래쪽 힌트는 모두 ${T(C, k)}입니다. 틀린 곳을 눌러 고치세요.`;
  } else if (A?.state === 'impossible') {
    warn = true;
    head = '맞는 보드가 없습니다';
    sub = S.known.some((v) => v !== null) ? '잘못 넣은 카드나 힌트를 눌러 고치세요.' : '힌트 중 하나가 게임과 다릅니다. 눌러서 고치세요.';
  } else if (A?.state === 'won') { head = '클리어!'; sub = '2와 3을 모두 열었습니다.'; } else if (A?.state === 'lost') { head = '찌리리공이 나왔습니다'; sub = '잘못 눌렀다면 되돌리기를 누르세요.'; } else if (A) {
    const b = A.best, p = A.p[b][0], i = focus.tile;
    head = p ? `가장 덜 위험한 칸, 찌리리공 ${pct(p)}` : `안전한 칸 ${A.safe.length}개, 노란 칸부터 여세요`;
    sub = `${where(b)} 칸을 열고 나온 카드를 누르세요.`;
    if (i !== undefined && i !== b) sub = S.known[i] !== null ? `${where(i)} 카드를 고칩니다.` : `${where(i)} 칸을 골랐습니다.`;
    else if (better()) sub = `클리어만 노린다면 마름모 칸이 낫습니다(${pct(A.bestProb)}에서 ${pct(A.clearProb)}로).`;
    if (S.level && set.usedLevel !== S.level) { sub = `레벨 ${S.level}에서는 나올 수 없는 힌트입니다. 레벨을 확인하세요.`; warn = true; }
  }
  $('status').className = warn ? 'warn' : '';
  $('status').innerHTML = `<strong>${head}</strong><span>${sub}</span>`;
}

function renderPad() {
  const pad = $('pad');
  pad.replaceChildren(); pad.className = '';
  const key = (html, fn, o = {}) => {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; b.disabled = !!o.off; b.className = o.cls || '';
    if (o.label) b.setAttribute('aria-label', o.label);
    b.addEventListener('click', fn); pad.append(b);
  };
  if (focus.hint !== undefined) {
    const { hint: i, part } = focus, h = S.hints[i];
    // 하나만 남았으면 줄 합 = 칸 합에서 답이 정해진다 — 그 키를 노랗게
    const rest = S.hints.filter((x, j) => j !== i), one = rest.every((x) => x[part] !== null);
    const sg = (j) => ((j < 5) === (i < 5) ? -1 : 1);
    const want = one ? S.hints.reduce((t, x, j) => (j === i ? t : t + sg(j) * x[part]), 0) : -1;
    if (part === 0) {
      pad.className = 'sum';
      for (let s = 0; s <= 15; s++) key(String(s), () => setHint(i, 0, s, true), { cls: s === want ? 'expect' : '' });
      key('이전', () => { const p = i ? { hint: i - 1, part: 0 } : focus; focus = p; typed = ''; render(); }, { off: !i, cls: 'back' });
      key('다음', () => { focus = i < 9 ? { hint: i + 1, part: 0 } : focus; typed = ''; render(); }, { off: i === 9, cls: 'back' });
    } else {
      pad.className = 'volt';
      for (let v = 0; v <= 5; v++) key(`${BALL}${v}`, () => setHint(i, 1, v), { off: h[0] !== null && !hintOk(h[0], v), cls: v === want ? 'expect' : '', label: `찌리리공 ${v}개` });
      pad.querySelectorAll('svg').forEach((s) => { s.style.height = '24px'; });
    }
    return;
  }
  if (A?.state === 'won' || A?.state === 'lost') {
    pad.className = 'end';
    const flipped = S.known.filter((v) => v > 0).length, lost = A.state === 'lost';
    const lv = S.level ? nextLevel(S.level, [...S.history, { won: !lost, lost, flipped }]) : 0;
    return key(lv ? `다음 판 시작 (레벨 ${lv})` : '다음 판 시작', newRound);
  }
  if (!A || (A.state !== 'play' && focus.tile === undefined)) return;
  if (focus.tile === undefined) focus = { tile: A.best };
  const i = focus.tile, open = S.known[i], p = A.state === 'play' ? A.p[i] : null;
  pad.className = 'card';
  for (const v of [1, 2, 3, 0]) key(v ? String(v) : BALL, () => setTile(i, v), { off: open === null && p && p[v] === 0, label: v ? `카드 ${v}` : '찌리리공' });
  if (open !== null) key('이 카드 다시 덮기', () => setTile(i, null), { cls: 'wide' });
  else if (A.maybeDone && S.known.some((v) => v !== null)) key('게임에서 클리어로 끝났어요', () => { S.cleared = true; newRound(); }, { cls: 'wide' });
}

// ── 키보드 ───────────────────────────────────────────────
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('select, input')) return;
  const k = e.key, d = /^[0-9]$/.test(k) ? +k : null;
  if (k === 'Backspace') { e.preventDefault(); return goBack(); }
  if (k.startsWith('Arrow')) { e.preventDefault(); return move(k); }
  if (focus.hint !== undefined) {
    const { hint: i, part } = focus;
    if (k === 'Enter' && typed) { e.preventDefault(); return setHint(i, 0, +typed); }
    if (d === null) return;
    if (part === 1) { if (S.hints[i][0] === null ? d <= 5 : hintOk(S.hints[i][0], d)) setHint(i, 1, d); return; }
    if (typed) { const s = +(typed + d); if (s <= 15) setHint(i, 0, s); return; }
    if (d >= 2) return setHint(i, 0, d);
    typed = k; return render();
  }
  if (k === 'Enter' && (A?.state === 'won' || A?.state === 'lost') && e.target === document.body) return newRound();
  if (focus.tile !== undefined && d !== null && d <= 3 && A) {
    if (S.known[focus.tile] !== null || (A.state === 'play' && A.p[focus.tile][d] > 0)) setTile(focus.tile, d);
  }
});
function move(k) {
  // 6×6 격자 위에서 움직인다. 힌트 상자는 위(합)·아래(찌리리공) 두 자리
  let r, c, part = focus.part || 0;
  if (focus.tile !== undefined) { r = focus.tile / 5 | 0; c = focus.tile % 5; } else if (focus.hint !== undefined) { [r, c] = focus.hint < 5 ? [focus.hint, 5] : [5, focus.hint - 5]; } else return;
  const hint = focus.hint !== undefined;
  if (k === 'ArrowDown' && hint && !part) part = 1;
  else if (k === 'ArrowUp' && hint && part) part = 0;
  else {
    r += k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0; c += k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
    if (k === 'ArrowDown') part = 0;
    if (k === 'ArrowUp') part = 1;
  }
  if (r < 0 || c < 0 || r > 5 || c > 5 || (r === 5 && c === 5)) return;
  if (r < 5 && c < 5) { if (!A) return; focus = { tile: r * 5 + c }; } else focus = { hint: r < 5 ? r : 5 + c, part };
  typed = ''; render();
}

// ── 카메라·사진 ──────────────────────────────────────────
const AUTO_KEY = 'voltorb-flip/auto-board';
let camHints = '', camCards = Array(25).fill(null), ended = false, lockedAt = 0;
let agreed = Array(25).fill(-Infinity); // 칸마다 앱과 카메라가 마지막으로 맞았던 때. -Infinity = 아직 맞춰 보지 않음
const forgetReading = () => { camHints = ''; };
const synced = () => camHints !== '' && camHints === JSON.stringify(S.hints);

/** 인식기가 확정한 것만 반영한다. cards 는 undefined=아직 모름, null=덮여 있음, 0~3=열린 카드. */
function applyReading(res) {
  const now = performance.now();
  let changed = false;
  const edit = () => { if (!changed) save(); changed = true; };
  if (res.hints) {
    const h = [...res.hints.rows, ...res.hints.cols], key = JSON.stringify(h);
    if (key !== camHints) {
      if (key !== JSON.stringify(S.hints)) {
        edit();
        // 이미 하던 판이 있으면 끝난 것으로 보고 새 판을 연다
        if (hintsDone() && S.known.some((v) => v !== null)) finish(); else S.known = Array(25).fill(null);
        S.hints = h;
      }
      camHints = key; camCards = Array(25).fill(null); agreed.fill(-Infinity); ended = false; lockedAt = now;
      compute(); navigator.vibrate?.(60);
    }
  }
  if (synced() && !ended) {
    // 찌리리공이 둘 이상 보이면 판이 끝나 게임이 카드를 모두 뒤집은 화면이다
    if (res.cards.filter((v) => v === 0).length > 1) ended = true;
    else {
      const over = A?.state === 'won' || A?.state === 'lost';
      res.cards.forEach((v, i) => {
        if (v === undefined) return;
        const mine = S.known[i];
        // 앱에만 있는 숫자(잘못 누른 것)는 지운다. 처음 맞출 때는 바로, 그 뒤로는 사람이 먼저 누르고
        // 카드를 뒤집는 사이일 수 있어 1.5초 기다린다. 카메라가 이미 본 카드는 판이 끝난 뒤 덮여도 남긴다.
        const wrong = mine !== null && (v === null ? !(over && camCards[i] !== null) : v !== mine && A?.state === 'impossible');
        if (!wrong) agreed[i] = now;
        else if (now - agreed[i] > 1500) { edit(); S.known[i] = v; camCards[i] = v; agreed[i] = now; }
      });
      if (changed) compute();
      if (A?.state === 'play' || A?.state === 'impossible') {
        // 카메라 값이 바뀐 칸만 넣는다 — 사람이 고친 값을 같은 인식 결과로 되돌리지 않는다
        res.cards.forEach((v, i) => {
          if (v == null || v === camCards[i]) return;
          if (S.known[i] !== v) { edit(); S.known[i] = v; }
          camCards[i] = v;
        });
      }
    }
  }
  if (changed) { advance(); render(); }
  // 카드까지 다 읽었으면(늦어도 1.2초 뒤) 보드로 넘어간다
  if (camera.on && $('auto').checked && synced() && !ended && (now - lockedAt > 1200 || res.cards.every((v) => v !== undefined))) camera.stop();
  return changed;
}
$('auto').checked = (() => { try { return localStorage.getItem(AUTO_KEY) !== '0'; } catch { return true; } })();
$('auto').addEventListener('change', (e) => { try { localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0'); } catch { /* 사생활 보호 모드 */ } });
const camera = createCamera({
  view: $('view'), video: $('video'), overlay: $('overlay'), error: $('view-error'),
  onReading: applyReading,
  onState: (on) => { $('cam').setAttribute('aria-pressed', on); $('cam').textContent = on ? '보드 보기' : '카메라'; $('board').hidden = on; },
  overlayInfo: () => ({ matched: synced(), A, known: S.known, ended }),
});
$('cam').addEventListener('click', () => { if (camera.on) camera.stop(); else { forgetReading(); camera.start(); } });
$('photo').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  $('status').className = ''; $('status').innerHTML = '<strong>사진을 읽는 중</strong>';
  const res = await readPhoto(f).catch(() => null);
  if (res?.hints) { camera.stop(); forgetReading(); applyReading(res); } else {
    $('status').className = 'warn';
    $('status').innerHTML = '<strong>사진에서 보드를 찾지 못했습니다</strong><span>하단 화면이 크고 또렷하게 나온 사진을 고르거나 숫자를 직접 누르세요.</span>';
  }
});
$('undo').addEventListener('click', goBack);
$('new').addEventListener('click', newRound);
$('open-known').addEventListener('click', () => { save(); for (const [i, v] of sure()) S.known[i] = v; advance(); render(); });
$('level').addEventListener('change', (e) => { save(); S.level = +e.target.value; S.history = []; advance(); render(); e.target.blur(); });

advance(); render();
