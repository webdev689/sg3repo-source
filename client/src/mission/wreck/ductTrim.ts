// Stencilled metal plates and contact marks in the conduits. No projected UI.
// The two directions on a lintel name what lies beyond the next bend.
import type { G, Point } from '../render/g.ts';
import type { Stop } from '../passages.ts';
import { black, iron, edge, dark, seed, steel } from './kit.ts';
import { bone, brass } from './insignia.ts';
import { tiles } from './skins.ts';
import { stamp } from './stamps.ts';

export const circuits = [
  { name: 'TRIAGE', target: 'INTAKE', hue: '#95e4d9', paint: '#528b87' },
  { name: 'PUMPS', target: 'POWER', hue: '#ffca75', paint: '#c18b40' },
  { name: 'QUARANTINE', target: 'ARCHIVE', hue: '#91d6ff', paint: '#448ca4' },
  { name: 'OSSUARY', target: 'DROP ZONE', hue: '#ff9a72', paint: '#994438' },
] as const;

function plate(id: number, reverse: boolean) {
  const { name, target, hue } = circuits[id]!;
  const title = reverse ? name : target;
  const key = 'dr-direction-' + title;
  const saved = tiles.get(key);
  if (saved) return saved;
  const sheet = new OffscreenCanvas(256, 64);
  const ctx = sheet.getContext('2d')!;
  const r = seed(15612 + id * 941);
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  rect(0, 0, 256, 64, black);
  rect(3, 3, 250, 58, '#1d2b34');
  rect(6, 6, 43, 52, hue);
  for (let i = 0; i < 16; i++) {
    rect(25 - i, 19 + i, 6, 5, black);
    rect(25 + i, 19 + i, 6, 5, black);
  }
  rect(25, 22, 6, 26, black);
  rect(57, 9, 5, 8, hue);
  rect(214, 9, 32, 2, hue);
  ctx.font = 'bold 12px monospace';
  ctx.fillText?.('DR  /  0' + (id + 1) + '    ' + (reverse ? 'RETURN' : name), 68, 17, 138);
  ctx.fillStyle = bone;
  ctx.font = 'bold 32px monospace';
  ctx.fillText?.(title, 56, 49, 184);
  for (let j = 0; j < 420; j++) rect(r() * 256, r() * 64, j % 4 === 0 ? 3 : 1, 1, j % 3 ? '#14171e87' : '#f2ffcc32');
  for (let j = 0; j < 8; j++) rect(63 + r() * 165, 55, 2 + j, 2, steel);
  tiles.set(key, sheet);
  return sheet;
}

export function lintel(g: G, v: Stop, top: number, id: number) {
  const { x, y, z } = v;
  const h = y + top - 0.36;
  const half = Math.min(1.15, v.r - 0.32);
  g.box(x, h, z, 2 * half + 0.16, 0.63, 0.17, black);
  for (const k of [-1, 1]) {
    g.box(x + k * half, h, z, 0.092, 0.61, 0.22, steel);
    g.box(x + k * half, h + 0.08, z, 0.097, 0.27, 0.24, brass);
    g.box(x, h + k * 0.3, z, 2 * half, 0.042, 0.23, iron);
    const end = z + k * 0.09;
    const side = k * (half - 0.053);
    g.tile(
      plate(id, k < 0),
      [x - side, h + 0.28, end],
      [x + side, h + 0.28, end],
      [x + side, h - 0.28, end],
      [x - side, h - 0.28, end],
    );
  }
}

// boot, toe, heel, then a missing patch in a single military sole
function tread() {
  const key = 'dr-boot';
  const saved = tiles.get(key);
  if (saved) return saved;
  const c = new OffscreenCanvas(32, 60);
  const brush = c.getContext('2d')!,
    random = seed(210);
  for (let b = 0; b < 53; b++)
    for (let a = 0; a < 30; a++) {
      const heel = b >= 39;
      const u = a - 14 - Math.round(b / 16);
      const cut = heel ? 11 : 14;
      if (Math.abs(u) > cut || (b > 33 && b < 39) || (u * u + (b - 12) * (b - 12) > 170 && b < 12)) continue;
      if ((b + Math.floor(Math.abs(u) / 3)) % 7 > 4 || random() < 0.2) continue;
      brush.fillStyle = random() < 0.63 ? '#571621' : '#33141e';
      brush.fillRect(a, b, 1, 1);
    }
  tiles.set(key, c);
  return c;
}

// Personal effects stay on the exact floor of the level, alongside the actual casualty.
export function marks(g: G, id: number, stop: Stop) {
  const { x, z, y } = stop;
  const patch = (img: OffscreenCanvas, x: number, z: number, w: number, h: number, angle: number, layer: number) => {
    const corner = (u: number, v: number): Point => [
      x + w * u * Math.cos(angle) - h * v * Math.sin(angle),
      y + 0.013 + 0.004 * layer,
      z + w * u * Math.sin(angle) + h * v * Math.cos(angle),
    ];
    g.tile(img, corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5));
  };
  if (id === 0) {
    // An overturned tray. One wheel dragged, the other skipped every few centimetres.
    patch(stamp(1), x + 1.4, z - 3.6, 1.49, 3.98, 0.07, 1);
    patch(stamp(0), x + 0.37, z - 2.8, 1.47, 1.1, 0.44, 2);
    patch(stamp(4), x + 1.27, z - 4.57, 0.72, 0.51, 0.29, 3);
    for (let j = 0; j < 3; j++)
      g.box(x + 1.3 - j * 0.28, y + 0.027, z - 3.6 - j * 0.48, 0.084, 0.039, 0.22, j === 1 ? brass : steel, j * 0.98);
    return;
  }
  const side = id === 2 ? 1 : -1;
  const cx = x + side * (id === 1 ? 1.9 : id === 2 ? 1.8 : 2);
  const cz = z - (id === 3 ? 3 : 2);
  patch(stamp(1), cx, cz, 0.91, 1.53, side * 0.36, 1);
  patch(stamp(1), cx + side * 0.32, cz + 0.11, 1.16, 0.94, -0.39, 2);
  // The tracks angle off a broken safety stripe, turning into the alcove.
  for (let j = 0; j < 5; j++) {
    patch(
      tread(),
      x + side * (0.45 + j * 0.28) + (j % 2 ? 0.095 : -0.095),
      z - 0.16 - j * 0.35,
      0.17,
      0.33,
      side * 0.63 + (j % 2 ? 0.12 : -0.13),
      3,
    );
  }
  if (id === 2) {
    // Ceramic pieces and a dropped signal coupler by the downlink.
    for (let j = 0; j < 5; j++)
      g.box(cx - 0.75 + j * 0.19, y + 0.04, cz - 0.87 + Math.sin(j) * 0.25, 0.1, 0.03, 0.14, j ? dark : edge, j);
  }
}
