// The treatment rail and the quarantine manifold share one pressure cabinet.
// Baked panels run at deck pixel density, with a separate, live circuit light.
import type { G } from '../render/g.ts';
import { abyss, bone, brass, plate } from './insignia.ts';
import { black, dark, edge, iron, seed, steel } from './kit.ts';
import { tiles } from './skins.ts';

function cabinet(ward: boolean, front: boolean) {
  const key = 'dr-cabinet-' + Number(ward) + '-' + Number(front);
  const saved = tiles.get(key);
  if (saved) return saved;
  const surface = new OffscreenCanvas(128, 256),
    ctx = surface.getContext('2d')!;
  const rand = seed(ward ? 922 : 401);
  const paint = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const hue = ward ? '#6cafa4' : '#c96c47';
  const label = (words: string, x: number, y: number, size: number, col: string) => {
    ctx.fillStyle = col;
    ctx.font = 'bold ' + size + 'px monospace';
    ctx.fillText(words, x, y, 108);
  };
  paint(0, 0, 128, 256, abyss);
  for (const [y, h] of [
    [0, 34],
    [36, 88],
    [126, 32],
    [160, 63],
    [225, 31],
  ] as const) {
    paint(3, y, 122, h, plate);
    paint(3, y, 122, 1, edge);
    paint(5, y + h - 3, 118, 3, dark);
    for (const x of [8, 117]) {
      paint(x, y + 4, 3, 3, black);
      paint(x, y + 6, 2, 1, steel);
    }
  }
  for (let i = 0; i < 5; i++) {
    paint(24, 4 + i * 5, 80, 3, black);
    paint(24, 6 + i * 5, 80, 1, steel);
  }
  paint(4, 49, 120, 62, dark);
  paint(4, 49, 120, 3, hue);
  paint(4, 108, 120, 3, hue);
  if (ward) {
    paint(17, 74, 30, 10, hue);
    paint(27, 64, 10, 30, hue);
  } else {
    for (let j = 0; j < 3; j++) {
      ctx.save();
      ctx.translate(32, 80);
      ctx.rotate((j * Math.PI * 2) / 3);
      paint(-4, -5, 8, -12, hue);
      paint(-9, -16, 18, 4, hue);
      ctx.restore();
    }
    paint(30, 78, 5, 5, bone);
  }
  label(ward ? 'MED' : 'ISO', 54, 87, 29, bone);
  label(ward ? (front ? 'SURGERY  01' : 'SURGERY  02') : front ? 'LOCKDOWN' : 'EXPOSURE', 15, 146, 14, hue);
  paint(16, 167, 63, 41, black);
  for (let i = 0; i < 7; i++) {
    paint(20, 170 + 5 * i, 8 + Math.floor(rand() * 39), 2, i === 4 ? hue : edge);
    paint(69, 170 + i * 5, 5, 2, i < 4 ? steel : hue);
  }
  for (let i = 0; i < 23; i++) paint(87 + i, 169, 1, 20, rand() < 0.5 ? bone : black);
  label(front ? 'B-4' : 'C-8', 86, 202, 10, bone);
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 14; j++) paint(14 + i * 12 - Math.floor(j / 2), 232 + j, 6, 1, ward ? steel : brass);
  for (let i = 0; i < 850; i++) {
    const x = Math.floor(rand() * 128),
      y = Math.floor(rand() * 256);
    paint(x, y, 1 + Math.floor(rand() * 3), 1, rand() > 0.57 ? '#bdc6bb29' : '#05070c55');
    if (y > 202 && rand() < 0.14) paint(x, y, 2, 3 + Math.floor(rand() * 28), '#120b095a');
  }
  tiles.set(key, surface);
  return surface;
}

export function endplate(g: G, x: number, y: number, z: number, w: number, s: number, ward: boolean) {
  const width = w * 0.47;
  const face = z + 0.012 * s;
  g.tile(
    cabinet(ward, s > 0),
    [x - s * width, y + 3.99, face],
    [x + s * width, y + 3.99, face],
    [x + s * width, y + 0.08, face],
    [x - s * width, y + 0.08, face],
  );
  for (const k of [-1, 1]) {
    const u = x + k * width;
    g.box(u, y + 2, face, 0.068, 4.04, 0.075, iron);
    for (const h of [0.27, 1.64, 3.5]) g.box(u, y + h, face, 0.128, 0.21, 0.113, steel);
  }
  for (const h of [0.12, 1.59, 3.48, 4.04]) g.box(x, y + h, face, w, 0.071, 0.088, dark);
  g.box(x, y + 3.43, face + s * 0.047, w * 0.53, 0.033, 0.03, ward ? '#82d8cb' : '#ff8052');
}

// A last trace stored on the trolley monitor. One bed has lost power.
export function monitor(g: G, x: number, y: number, z: number, live: boolean) {
  const key = 'dr-trace-' + Number(live);
  if (!tiles.has(key)) {
    const c = new OffscreenCanvas(96, 56),
      ctx = c.getContext('2d')!;
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, 96, 56);
    ctx.fillStyle = live ? '#193a44' : abyss;
    for (let i = 0; i < 96; i += 8) ctx.fillRect(i, 0, 1, 56);
    for (let j = 0; j < 56; j += 8) ctx.fillRect(0, j, 96, 1);
    ctx.fillStyle = live ? '#74d6ae' : '#aa644e';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(live ? 'ECG  II     --' : 'NO SIGNAL', 5, 12);
    if (live) {
      ctx.strokeStyle = '#8bdcc3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [u, v] of [
        [3, 31],
        [11, 31],
        [14, 28],
        [19, 35],
        [22, 17],
        [26, 43],
        [30, 30],
        [35, 31],
        [40, 27],
        [46, 31],
        [92, 31],
      ] as const)
        ctx.lineTo(u, v);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) ctx.fillRect(5 + 7 * i, 48, 5, 3);
    tiles.set(key, c);
  }
  g.tile(
    tiles.get(key)!,
    [x, y + 0.22, z + 0.36],
    [x, y + 0.22, z - 0.36],
    [x, y - 0.22, z - 0.36],
    [x, y - 0.22, z + 0.36],
  );
}
