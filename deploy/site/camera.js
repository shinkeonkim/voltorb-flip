import { createReader, locate, project, warp, H, W } from './reader.js';

const SIZE = 640;
const grab = (canvas, src, sx, sy, s) => {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = canvas.height = SIZE;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, sx, sy, s, s, 0, 0, SIZE, SIZE);
  return g.getImageData(0, 0, SIZE, SIZE);
};

export function createCamera({ view, video, overlay, error, onReading, onState, overlayInfo }) {
  const reader = createReader(), buf = document.createElement('canvas');
  let stream = null, timer = 0, last = null, wake = null, token = 0;
  const cam = {
    on: false,
    async start() {
      const my = ++token;
      cam.on = true; view.hidden = false; error.hidden = true; last = null; reader.reset(); onState(true); cam.draw();
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (my !== token) { s.getTracks().forEach((t) => t.stop()); return; } // 허용을 기다리는 사이 껐다
        stream = s; video.srcObject = s;
        await video.play();
        wake = await navigator.wakeLock?.request('screen').catch(() => null);
        if (my === token) loop(my); else wake?.release();
      } catch (e) {
        if (my !== token) return;
        error.hidden = false;
        error.textContent = {
          NotAllowedError: '카메라 권한이 꺼져 있습니다. 브라우저 설정에서 이 사이트의 카메라를 허용한 뒤 다시 누르세요.',
          NotFoundError: '카메라를 찾지 못했습니다. 사진 읽기나 숫자 입력을 쓰세요.',
          NotReadableError: '다른 앱이 카메라를 쓰고 있습니다. 그 앱을 닫고 다시 누르세요.',
        }[e.name] || '이 브라우저에서는 카메라를 열 수 없습니다. 사진 읽기나 숫자 입력을 쓰세요.';
      }
    },
    stop() {
      if (!cam.on) return;
      token++; cam.on = false; clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null;
      wake?.release(); wake = null; view.hidden = true; onState(false);
    },
    draw() { if (cam.on) paint(overlay, last, overlayInfo()); },
  };
  function loop(my) {
    if (my !== token) return;
    if (video.videoWidth && !document.hidden) {
      const s = Math.min(video.videoWidth, video.videoHeight);
      last = reader.frame(grab(buf, video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s));
      if (!onReading(last)) cam.draw(); // 바뀐 것이 있으면 onReading 이 다시 그린다
    }
    timer = setTimeout(loop, 50, my);
  }
  return cam;
}

function paint(cv, r, { matched, A, known, ended }) {
  const px = Math.round(cv.clientWidth * Math.min(devicePixelRatio, 2)) || SIZE;
  cv.width = cv.height = px;
  const g = cv.getContext('2d'), k = px / SIZE, F = 'system-ui, sans-serif';
  g.scale(k, k);
  const say = (t) => {
    g.font = `700 25px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(t).width + 32;
    g.fillStyle = 'rgba(10,40,30,.86)'; g.fillRect((SIZE - w) / 2, SIZE - 54, w, 44);
    g.fillStyle = '#fff'; g.fillText(t, SIZE / 2, SIZE - 31);
  };
  if (!r?.found) {
    // 맞출 자리: 보드 모양 5×5 + 힌트 줄
    const w = SIZE * 0.76, x = (SIZE - w) / 2, y = (SIZE - w * H / W) / 2 - 12, u = w / W;
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3;
    g.strokeRect(x, y, w, H * u);
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (i + j < 10) g.strokeRect(x + (8 + 32 * j) * u, y + (8 + 32 * i) * u, 24 * u, 24 * u);
    return say('하단 화면의 보드를 네모에 맞추세요');
  }
  const m = warp(r.q);
  const quad = (x, y, w, h) => { g.beginPath(); for (const [a, b] of [[0, 0], [w, 0], [w, h], [0, h]]) g.lineTo(...project(m, x + a, y + b)); g.closePath(); };
  quad(2, 2, W - 4, H - 3); g.lineWidth = 4; g.strokeStyle = matched ? '#ffcd31' : '#fff'; g.stroke();
  if (!matched || !A) return say('숫자를 읽는 중');
  if (A.state === 'play' && !ended) {
    for (let i = 0; i < 25; i++) {
      if (known[i] !== null) continue;
      const x = (i % 5) * 32 + 8, y = (i / 5 | 0) * 32 + 8, p = A.p[i], best = i === A.best, idle = p[2] + p[3] === 0;
      quad(x, y, 24, 24);
      g.fillStyle = best ? '#ffcd31' : idle ? 'rgba(15,60,45,.55)' : p[0] === 0 ? 'rgba(234,255,247,.93)' : 'rgba(15,60,45,.8)'; g.fill();
      if (best) { g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); }
      const [cx, cy] = project(m, x + 12, y + 12), [ex] = project(m, x + 24, y + 12);
      g.font = `800 ${(ex - cx) * (best ? 0.95 : 0.8)}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = best || (!idle && p[0] === 0) ? '#16322a' : idle ? '#a9d3c4' : '#fff';
      g.fillText(`${Math.round(p[0] * 100)}%`, cx, cy);
    }
    return say('노란 칸을 여세요');
  }
  say(A.state === 'won' ? '클리어! 다음 판을 비추세요' : A.state === 'impossible' ? '카드를 다시 확인하세요' : '판이 끝났습니다. 다음 판을 비추세요');
}

/** 사진·캡처에서 읽기 — 보드가 어디에 얼마나 크게 있는지 몰라 여러 자리를 훑는다 */
export async function readPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width: w, height: h } = bmp, buf = document.createElement('canvas'), L = Math.max(w, h), M = Math.min(w, h);
  let best = null;
  for (const s of [L * 1.05, M, M * 0.75, M * 0.55]) {
    const steps = (d) => { const room = d - s; if (room <= 0) return [room / 2]; const n = Math.ceil(room / (s * 0.3)); return Array.from({ length: n + 1 }, (_, i) => (room * i) / n); };
    for (const y of steps(h)) for (const x of steps(w)) {
      const img = grab(buf, bmp, x, y, s), p = locate(img);
      if (!best || p.score > best.score) best = { ...p, img };
    }
    if (best.score > 0.85) break;
    await new Promise((r) => setTimeout(r));
  }
  bmp.close();
  const reader = createReader();
  let res = null;
  for (let i = 0; i < 4; i++) res = reader.frame(best.img);
  return res;
}
