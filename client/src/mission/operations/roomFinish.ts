// The load-bearing pieces come from the floor plan. Linings stay on their faces, so a window,
// lost storey or breach removes its own trim without needing another list of damage exceptions.
import type { Colour } from '../render/g.ts';
import type { Solid } from './breakable.ts';
import { figures } from './cityBacks.ts';
import type { Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, walls } from './facades.ts';
import type { Room } from './interiors.ts';
import { bone, coal, frame, lamp, rust, shining, signal, steel, trim, yellow } from './siteKit.ts';
import type { roomLight } from './roomLight.ts';
import type { Floor } from './storeys.ts';

const amber = shining(0xff8136);
const cold = shining(0xc0e0dc);

export function lining(c: Colony, room: Room, i: number, lit: boolean) {
  const base = { home: 0x988a79, office: 0x6e7c7c, market: 0x95856b, plant: 0x666358, freight: 0x64686c }[room.use];
  return tone(c.wallTint, base, 0.64, (lit ? 0.88 : 0.63) + hash(room.seed, 416, i) * 0.11);
}

/** One plinth for each surviving length of wall. Horizontal cuts above the sill get no baseboard. */
export function skirting(c: Colony, solid: Solid, room: Room, lit: boolean) {
  const [x, z, w, d, low, high] = solid;
  if (low > 0.01 || high < 0.24) return;
  const across = Math.abs(z - room.z) > room.d / 2 - 0.4,
    q = across ? 0 : Math.sign(x),
    r = across ? Math.sign(z - room.z) : 0;
  const dark = tone(c.paint, 0x25292b, 0.64);
  const band = (y: number, h: number, col: Colour, inset: number) =>
    walls(c, w / 2, d / 2, x, z).pane(
      across ? (r > 0 ? 2 : 0) : q > 0 ? 3 : 1,
      -(across ? w : d) / 2,
      (across ? w : d) / 2,
      y - h / 2,
      y + h / 2,
      inset,
      col,
    );
  band(0.085, 0.17, frame, 0.02);
  if (high < 0.68) return;
  band(0.35, 0.38, dark, 0.012);
  band(0.58, 0.034, lit ? c.accent : rust, 0.026);
  if (high > 2.18) band(high - 0.12, 0.18, steel, 0.034);
}

/** Follow each plate separately. Nothing spans the rectangular stair opening, even under a setback. */
export function seams(
  c: Colony,
  pieces: readonly Solid[],
  room: Room,
  flight: Solid | undefined,
  i: number,
  lit: boolean,
  lights?: ReturnType<typeof roomLight>,
) {
  const { box } = c;
  const { w, d, z, seed, use, height } = room;
  const bonded = use === 'home' || use === 'market',
    industrial = use === 'plant' || use === 'freight';
  const seam = 0x30383b,
    seamY = 0.003;
  const gap = flight && i > 0 ? flight : undefined;
  const line = (x: number, v: number, width: number, deep: number) => {
    if (width <= 0.02 || deep <= 0.02) return;
    const a = x - width / 2,
      b = x + width / 2,
      l = v - deep / 2,
      r = v + deep / 2;
    c.quad([a, seamY, l], [a, seamY, r], [b, seamY, r], [b, seamY, l], seam);
  };
  const n = Math.min(12, Math.floor(w / (bonded ? 1.5 : 2.25)));
  for (let j = 1; j < n; j++) {
    const x = w * (j / n - 0.5);
    if (gap && Math.abs(x - gap[0]) < gap[2] / 2 + 0.02) {
      const a = gap[1] - gap[3] / 2,
        b = gap[1] + gap[3] / 2;
      line(x, (z - d / 2 + a) / 2, 0.024, a - z + d / 2);
      line(x, (z + d / 2 + b) / 2, 0.024, z + d / 2 - b);
    } else line(x, z, 0.024, d - 0.1);
  }
  const m = Math.min(11, Math.floor(d / (bonded ? 1.7 : 2.8)));
  for (let j = 1; j < m; j++) {
    const v = z + d * (j / m - 0.5);
    if (gap && Math.abs(v - gap[1]) < gap[3] / 2 + 0.02) {
      const a = gap[0] - gap[2] / 2,
        b = gap[0] + gap[2] / 2;
      line((-w / 2 + a) / 2, v, a + w / 2, 0.024);
      line((w / 2 + b) / 2, v, w / 2 - b, 0.024);
    } else line(0, v, w - 0.1, 0.024);
  }
  if (!pieces.length) return;
  // Encased conduits and metal suspension channels run on the underside of the slab.
  const drop = Math.min(0.19, Math.max(0.02, height - 2.07));
  for (const [x, v, width, deep] of pieces) {
    if (width < 1.2 || deep < 1.5) continue;
    const wide = width > deep,
      span = (wide ? width : deep) - 0.6;
    const element = (u: number, y: number, side: number, length: number, h: number, t: number, col: Colour) =>
      box(wide ? x + u : x + side, height - y, wide ? v + side : v + u, wide ? length : t, h, wide ? t : length, col);
    element(0, drop * 0.32, 0, span, 0.09, 0.24, frame);
    if (span < 1.5) continue;
    const count = Math.min(4, Math.max(1, Math.round(span / 5.2)));
    const length = Math.min(span / count - 0.16, industrial ? 2.35 : 1.7);
    for (let j = 0; j < count; j++) {
      const pos = span * ((j + 0.5) / count - 0.5);
      const alive = hash(seed, 570 + i, Math.round(x * 100), j) > (lit ? 0.12 : 0.74);
      const lens = lit ? (bonded ? lamp : cold) : amber;
      const y = drop * 0.56 + 0.05;
      if (alive)
        lights?.strip(
          wide ? x + pos : x,
          height - y,
          wide ? v : v + pos,
          wide ? length - 0.18 : 0.19,
          wide ? 0.19 : length - 0.18,
          lens,
        );
      element(pos, drop * 0.56, 0, length, 0.08, 0.37, alive ? tone(0x38444b, lens, 0.23) : steel);
      element(pos, y, 0, length - 0.18, 0.035, 0.19, alive ? lens : coal);
    }
    if (industrial && Math.min(width, deep) > 2.7) {
      element(0, drop * 0.42, -0.51, span, 0.08, 0.12, trim);
      element(0, drop * 0.42, -0.66, span, 0.08, 0.095, rust);
    }
  }
}

/** The landing is indexed on the side of the actual shaft, visible head-on when coming from storage.
 * Keep the old number at the back only when the wall is solid. */
export function casing(c: Colony, floor: Floor, shaft: Solid, i: number, lit: boolean) {
  const { guards, flight, room, open } = floor;
  const [x, z, w, d] = shaft;
  const { box } = c;
  const stripe = lit ? (room.use === 'home' ? c.accent : yellow) : rust;
  const light = lit ? signal : amber;
  for (const [u, v, width, deep, , h] of guards) {
    if (width > deep) continue;
    const s = Math.sign(u - x);
    const panel = walls(c, width / 2 + 0.01, deep / 2, u, v);
    const face = s === 1 ? 1 : 3;
    panel.slab(face, 0, 0.14, 0.01, deep, 0.28, 0.05, coal);
    panel.slab(face, 0, h - 0.075, 0.01, deep, 0.15, 0.06, steel);
    for (const end of [-1, 1]) {
      const b = end * (deep / 2 - 0.083);
      panel.slab(face, b, h / 2, 0.01, 0.155, h, 0.055, frame);
      panel.slab(face, b, Math.min(1.19, h * 0.72), 0.045, 0.09, 0.29, 0.035, stripe);
    }
    if (flight) {
      panel.slab(face, 0, 0.36, 0.012, deep - 0.16, 0.085, 0.04, stripe);
      const count = Math.ceil(deep / 1.85);
      for (let k = 1; k < count; k++)
        panel.slab(face, deep * (k / count - 0.5), h / 2, 0.006, 0.035, h - 0.3, 0.018, steel);
    }
    // At the last surviving landing, fit the sign on the low rail and point back to the descent.
    const towards = flight ? s : -s;
    const signW = Math.min(1.55, deep * 0.39);
    const u0 = -towards * (deep / 2 - signW / 2 - 0.28);
    const cy = flight ? Math.min(1.59, h - 0.65) : h / 2 + 0.05;
    const size = flight ? 0.6 : 0.39;
    const plaque = flight ? 0.98 : 0.59;
    panel.slab(face, u0, cy, 0.02, signW, plaque, 0.058, frame);
    panel.slab(face, u0, cy + plaque / 2, 0.04, signW, 0.045, 0.06, light);
    figures(panel, face, u0 * c.mirror - (i < 9 ? 0.3 : 0.7) * size, cy - size / 2, size, i + 1, bone, c.mirror);
    for (let k = 0; k < 2; k++) {
      const a = towards * (0.5 + k * 0.35),
        b = a - towards * 0.24;
      for (const dir of [-1, 1])
        c.quad(
          panel.at(face, a, cy + (dir * size) / 2, 0.044),
          panel.at(face, b, cy, 0.044),
          panel.at(face, b - towards * 0.14, cy, 0.044),
          panel.at(face, a - towards * 0.14, cy + (dir * size) / 2, 0.044),
          stripe,
        );
    }
  }
  if (flight) {
    const v = z + d / 2;
    // Raised landing and the two sides have continuous edging. Only the paint is across the walking line.
    box(x, 0.012, v + 0.18, w, 0.014, 0.26, frame);
    for (let k = 0; k < 8; k++) box(x + ((k + 0.5) / 8 - 0.5) * w, 0.022, v + 0.18, 0.14, 0.01, 0.22, stripe, 0.33);
    for (const s of [-1, 1]) {
      const u = x + s * (w / 2 + 0.082);
      box(u, 1.51, v + 0.015, 0.118, 0.71, 0.038, coal);
      box(u, 1.58, v + 0.041, 0.067, 0.43, 0.024, light);
    }
    if (room.height > 2.34) {
      box(x, room.height - 0.11, v, w, 0.18, 0.18, steel);
      box(x, room.height - 0.11, v + 0.1, w * 0.51, 0.08, 0.035, lit ? lamp : amber);
    }
  }
  if (!open && !lit) {
    box(x, 0.01, z - d / 2 - 0.39, 0.62, 0.018, 0.09, rust);
    box(x, 0.01, z - d / 2 - 0.56, 0.62, 0.018, 0.09, rust);
  }
}

/** Shallow floor marks follow the small footprint of each fitting. A rug cannot bridge a stair void. */
export function livedIn(c: Colony, room: Room, floor: number, lit: boolean) {
  const { w, d, z, seed, use } = room;
  const home = use === 'home';
  const textile = [0x5a3931, 0x314a4f, 0x464c3d, 0x4a3841][(seed + floor) & 3]!;
  for (const {
    type,
    solid: [x, v, a, b],
  } of room.fittings) {
    const patch = (u: number, t: number, width: number, depth: number, y: number, ink: Colour) => {
      const l = x + u - width / 2,
        r = l + width,
        p = v + t - depth / 2,
        q = p + depth;
      c.quad([l, y, p], [l, y, q], [r, y, q], [r, y, p], ink);
    };
    if (home && x > 1.9 && (type === 'bunk' || type === 'sofa')) {
      const wide = Math.min(a + 0.94, w - 2 * x - 0.82, 2 * x - 0.85),
        deep = b + 0.98;
      patch(0, 0, wide, deep, 0.006, lit ? textile : 0x383534);
      for (const side of [-1, 1]) {
        patch(side * (wide / 2 - 0.13), 0, 0.047, deep - 0.21, 0.008, trim);
        patch(0, side * (deep / 2 - 0.12), wide - 0.22, 0.046, 0.008, trim);
        patch(0, side * (deep / 2 - 0.22), wide - 0.38, 0.035, 0.008, lit ? c.accent : rust);
      }
    }
    if (type !== 'partition') {
      patch(0, 0.03, a + 0.21, b + 0.16, 0.011, 0x37393a);
      patch(0, 0, a + 0.065, b + 0.07, 0.014, 0x24282a);
    }
  }
  if (!room.door || d < 7.5 || w < 8.1) return;
  // Printed district notices are flush to the long, windowless wall. Only depth offsets, no collision boxes.
  const wall = walls(c, 0, 0, w / 2 - 0.32, z);
  const pane = (u: number, v: number, width: number, height: number, out: number, ink: Colour) =>
    wall.pane(3, u - width / 2, u + width / 2, v - height / 2, v + height / 2, out, ink);
  const u = (hash(seed, 91, floor) - 0.5) * d * 0.21;
  pane(u, 1.74, 2.68, 1.55, 0.013, frame);
  pane(u, 1.74, 2.52, 1.4, 0.024, home ? textile : 0x334345);
  if (home) {
    // A worn print of the spires against the moon, with a different skyline in each room.
    const ink = lit ? 0xd5a868 : 0x86715d;
    for (let j = -4; j <= 4; j++)
      pane(u + 0.49, 1.89 + j * 0.082, Math.sqrt(1 - (j * j) / 22) * 0.74, 0.085, 0.031, ink);
    for (let j = 0; j < 13; j++) {
      const high = 0.13 + hash(seed, j, floor) * 0.62;
      pane(u - 1.13 + j * 0.187, 1.25 + high * 0.5, 0.19, high, 0.043 + j * 0.00035, j % 3 ? coal : steel);
    }
  } else {
    for (let j = 0; j < 4; j++) {
      pane(u - 0.85, 1.42 + j * 0.212, 0.45, 0.127, 0.032, j === 3 ? rust : steel);
      pane(u + 0.28, 1.42 + j * 0.212, 0.75 + hash(seed, j, floor) * 0.76, 0.064, 0.032, j === 3 ? bone : trim);
    }
    pane(u, 2.27, 2.27, 0.089, 0.032, lit ? c.accent : rust);
  }
  pane(u - 0.68, 1.14, 0.89, 0.041, 0.05, bone);
  if (!lit) {
    for (let j = 0; j < 6; j++) {
      const high = 0.16 + hash(seed, 64, j) * 1.19;
      pane(u - 1.23 + j * 0.465, 2.49 - high * 0.5, 0.042 + j * 0.007, high, 0.06, 0x383334);
    }
  }
}
