// A medical scanner and its twin, one room ahead. Its live tracing passes
// through seven stars in the glass. The second machine has lost the glass.
import type { G, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { fitting, type OnWall } from './ductMount.ts';
import { abyss, brass, plate, bone } from './insignia.ts';
import { TAU, black, cold, copper, dark, iron, steel, warm, seed, rope, roomLight, cos, sin, tint } from './kit.ts';
import { tiles } from './skins.ts';
import { gouge, hand, wardCross } from './walkStamps.ts';

const blue = '#80f3ef',
  shadow = '#050917',
  rose = '#dc6b74';
const stars = [
  [-1.52, -0.24],
  [-0.99, -0.32],
  [-0.51, 0.65],
  [-0.17, -0.81],
  [0.1, 0.03],
  [0.48, -0.24],
  [1.55, -0.24],
] as const;
type Island = Run['walls'][number];

// Project the same seven readings into the 96 × 56 bedside display.
// The visor, the monitor and the glass report the same 68 beats per minute.
export const pulseRate = 68;
export const readings = stars.map(([x, y]) => [3 + ((x + 1.52) * 89) / 3.07, 31 - (y + 0.24) * 16] as const);

function position(t: number) {
  return ((t * pulseRate) / 60) % 1;
}

function flash(t: number, index: number) {
  const offset = position(t) - (readings[index]![0] - 3) / 89;
  return Math.max(0, cos(TAU * offset)) ** 8;
}

/** The leading dot travels along the actual trace, including the sudden drop. */
export function readPulse(t: number) {
  const x = 3 + position(t) * 89;
  let i = 1;
  while (i < readings.length - 1 && readings[i]![0] < x) i++;
  const [u, a] = readings[i - 1]!;
  const [v, b] = readings[i]!;
  return { x, y: a + ((x - u) * (b - a)) / (v - u), peak: flash(t, 2) };
}

/** Dust bands. At the centre, the stars stop. A thin
 * horizontal filament crosses the empty disc on its near side. */
function negative(rupture: boolean) {
  const key = rupture ? 'hollow-negative' : 'hollow-field';
  const saved = tiles.get(key);
  if (saved) return saved;
  const tile = new OffscreenCanvas(256, 192);
  const pen = tile.getContext('2d')!;
  const r = seed(127);
  pen.fillStyle = shadow;
  pen.fillRect(0, 0, 256, 192);
  const paints = rupture
    ? ['#16122a', '#3f2444', '#71324f', '#aa4a57', '#f28562', '#ffe5a0']
    : ['#081926', '#112840', '#153956', '#1f5774', '#438994', '#90e9de'];
  const dust = (x: number, y: number, n: number, col: string) => {
    pen.fillStyle = col;
    pen.fillRect(Math.round(128 + x), Math.round(96 + y), n, n);
  };
  for (let j = 0; j < 18000; j++) {
    const radius = 14 + r() * 150;
    const angle = ((j % 3) * TAU) / 3 - radius * 0.025 + r() * 0.88 + sin(radius * 0.068) * 0.48;
    const scatter = r() ** 3 * (9 + radius * 0.3);
    const x = radius * cos(angle) + scatter * sin(9 * angle);
    const y = radius * sin(angle) * 0.54 - x * 0.22 + scatter * cos(8 * angle);
    const heat = Math.max(0, Math.min(4, Math.floor(3.8 - radius / 39 - scatter / 12 + r() * 1.3)));
    dust(x, y, 1 + Math.floor(r() * 2), paints[heat]!);
  }
  for (let i = 0; i < 435; i++) {
    const x = 256 * r() - 128,
      y = 192 * r() - 96;
    dust(x, y, 1, i % 9 ? '#638da9' : cold);
    if (i % 29 === 0) {
      dust(x - 1, y, 2, bone);
      dust(x, y - 1, 1, bone);
      dust(x, y + 2, 1, bone);
    }
  }
  if (rupture) {
    for (let y = -52; y <= 52; y++)
      for (let x = -52; x <= 52; x++) {
        const d = Math.hypot(x, y);
        if (d < 42.5) dust(x, y, 1, '#02040d');
        else if (d < 45 + r() * 3) dust(x, y, 1, paints[Math.floor(r() * 4) + 2]!);
      }
    for (let i = 0; i < 2400; i++) {
      const x = r() * 256 - 128;
      const arc = 0.016 * x ** 2;
      const y = 0.18 * x + (i % 5 === 0 ? -1.15 : 1) * Math.max(1.3, 20 - arc) * 0.5;
      dust(x, y + r() ** 2 * (4 + Math.abs(x) * 0.09), 1, paints[Math.floor(r() * 5) + 1]!);
    }
  } else {
    for (let i = 0; i < 256; i += 14) {
      pen.fillStyle = '#263e55';
      pen.fillRect(i, 7, 1, 3);
      pen.fillRect(i, 180, 1, 3);
    }
  }
  tiles.set(key, tile);
  return tile;
}

function shell(g: G, solid: Island, y: number, rupture: boolean) {
  const { x, z, w, d } = solid;
  const half = w / 2;
  g.box(x, y + 2.35, z, w - 0.165, 4.72, d - 0.12, abyss);
  for (const side of [-1, 1]) {
    const face: OnWall = (u, h, a) => [x + side * (half + a), y + h, z - side * u];
    const { slab, sheet, bar } = fitting(g, face);
    slab(0, 2.17, 4.07, 3.22, -0.036, black, -0.11);
    slab(0, 0.35, 4.28, 0.7, 0, iron, -0.13);
    slab(0, 4.23, 4.28, 0.81, 0, plate, -0.13);
    sheet(0, 2.22, 3.81, 2.93, -0.022, negative(rupture));
    for (const sign of [-1, 1]) {
      slab(sign * 2.02, 2.24, 0.21, 3.14, -0.002, plate, -0.064);
      slab(sign * 1.9, 2.24, 0.048, 3.16, 0.012, brass);
      for (let j = 0; j < 7; j++) {
        slab(sign * 2.05, 1 + j * 0.43, 0.12, 0.18, 0.027, steel);
        sheet(sign * 2.05, 1.035 + j * 0.43, 0.08, 0.032, 0.031, j === 2 ? warm : black);
      }
      const h = sign > 0 ? 3.79 : 0.68;
      bar(-2.08, h, 0, 2.08, h, 0, 0.064, copper);
      sheet(0, h + 0.14 * sign, 3.6, 0.037, 0.003, rupture ? rose : blue);
    }
    for (let k = 0; k < 11; k++) {
      const u = (k - 5) * 0.34;
      slab(u, 0.27, 0.29, 0.3, 0.034, dark);
      sheet(u, 0.29, 0.18, 0.042, 0.04, k % 3 ? iron : steel);
      slab(u, 4.26, 0.24, 0.27, 0.04, dark);
      sheet(u, 4.33, 0.17, 0.029, 0.045, k % 2 ? iron : steel);
    }
    // The same clinical mark as the other triage stations survives on the end cap.
    const end: OnWall = (u, h, a) => [x + u * side, y + h, z + side * (d * 0.5 + a)];
    const cap = fitting(g, end);
    cap.slab(0, 2.36, w - 0.06, 4.7, 0, iron, -0.08);
    cap.slab(0, 2.02, 1.45, 3.38, 0.015, black);
    cap.sheet(0, 2.17, 1.39, 2.69, 0.022, negative(rupture));
    cap.sheet(0, 4.13, 0.64, 0.64, 0.015, wardCross());
    for (const sign of [-1, 1]) {
      cap.slab(sign * 0.795, 2.2, 0.056, 3, 0.016, copper);
      cap.sheet(sign * 0.792, 2.33, 0.026, 2.6, 0.02, rupture ? rose : blue);
      cap.bar(sign * 0.8, 0.42, 0.04, sign * 0.8, 0.73, 0.04, 0.036, brass);
    }
    if (rupture) {
      const r = seed(side + 712);
      for (let j = 0; j < 26; j++) {
        const high = j % 2 === 0;
        const u = (r() - 0.5) * 3.54,
          h = high ? 3.73 : 0.73;
        const tooth = face(u + 0.2 * r() - 0.1, h + (high ? -1 : 1) * (r() * 0.63 + 0.12), 0.061);
        g.tri(face(u - 0.127, h, 0), face(u + 0.13, h, 0), tooth, j % 2 ? iron : plate);
        g.rod(face(u + 0.13, h, 0), tooth, 0.013, j % 3 ? rose : steel, 3);
      }
      sheet(-1.41, 2.65, 0.64, 0.8, 0.016, gouge(3));
      cap.sheet(0.28, 1.98, 0.54, 0.7, 0.039, hand(1));
    } else {
      sheet(-1.32, 2.67, 0.52, 0.64, 0.017, hand(0));
      sheet(0.78, 1.42, 0.4, 0.48, 0.017, hand(1));
      for (let i = 1; i < stars.length; i++) {
        const [u, v] = stars[i - 1]!,
          [a, b] = stars[i]!;
        bar(u, 2.15 + v, 0.024, a, 2.15 + b, 0.024, 0.011, blue, 4);
      }
    }
  }
}

function trace(g: G, solid: Island, y: number, t: number, rupture: boolean) {
  const { x, z, w } = solid;
  const pulse = flash(t, 2);
  for (const side of [-1, 1]) {
    const plane = x + (w / 2 + 0.052) * side;
    if (!rupture) {
      for (let i = 0; i < stars.length; i++) {
        const [u, v] = stars[i]!;
        const h = y + 2.15 + v,
          depth = z - side * u;
        const bright = flash(t, i);
        g.rod([plane, h, depth], [plane + side * 0.039, h, depth], 0.042 + 0.025 * bright, i === 2 ? warm : cold, 6);
        g.glow(plane + side * 0.08, h, depth, 0.32 + 0.28 * bright, blue, 0.42 + 0.5 * bright);
      }
    } else {
      // Needle tips turn under the glass. Their shadows never leave the cabinet.
      for (let i = 0; i < 12; i++) {
        const p = t * 0.29 + (i * TAU) / 12;
        const at = (a: number, d: number): Point => [
          plane + side * (0.022 + 0.016 * cos(a)),
          y + 2.22 + sin(a) * d - side * 0.17 * cos(a),
          z - side * cos(a) * d,
        ];
        g.tri(at(p, 0.81), at(p + 0.14, 1.09), at(p + 0.31, 0.66), i % 3 ? tint(rose, 0.64) : warm);
      }
    }
  }
  const col = rupture ? rose : blue;
  g.glow(x, y + 2.28, z + solid.d / 2 + 0.13, 2.03, col, 0.14 + 0.16 * pulse);
  roomLight(g, x + (rupture ? -1.42 : 1.42), y + 2.41, z, col, 0.77 + 0.32 * pulse, 6.8);
}

/** Anchor both installations to the hull supplied by the room. The passage
 * remains solid on a retreat even after the gun rack has been breached. */
export function drawSignal(g: G, solid: Island, y: number, t: number, steady: boolean) {
  const rupture = solid.z === 335;
  g.cache('dr-scanner-' + solid.z, () => shell(g, solid, y, rupture));
  trace(g, solid, y, steady ? 0.59 : t, rupture);
}

/** A ribbed arch of the same cables as the cuts, caught halfway through
 * the ceiling. The loose ends strain up into it instead of hanging down. */
export function aperture(g: G, t: number, steady: boolean) {
  const x = -1.03,
    z = 335.77,
    h = 5.94;
  g.cache('hollow-crown', () => {
    const r = seed(877);
    const edge = (a: number, d: number, y: number): Point => [x + cos(a) * d, h + y, z + sin(a) * d];
    g.tile(
      negative(true),
      [x - 2.42, h, z - 1.77],
      [x + 2.42, h, z - 1.77],
      [x + 2.42, h, z + 1.77],
      [x - 2.42, h, z + 1.77],
    );
    for (let j = 0; j < 24; j++) {
      const a = (j * TAU) / 24;
      const next = a + TAU / 24;
      g.quad(
        edge(a, 1.61, 0),
        edge(next, 1.61, 0),
        edge(next, 2.41, -0.14),
        edge(a, 2.41, -0.14),
        j % 2 ? black : dark,
      );
      g.rod(edge(a, 1.64, -0.043), edge(next, 1.64, -0.043), 0.035, j % 3 ? rose : warm, 5);
      const length = 0.23 + r() * 0.71;
      rope(
        g,
        [
          edge(a, 2.91, 0.14),
          edge(a, 2.28, -length * 0.43),
          edge(a + 0.16, 1.87, -length),
          edge(a + 0.32, 1.46, -0.36),
          edge(a + 0.48, 1.24, -0.07),
        ],
        0.092,
        j % 3 ? copper : '#853241',
        6,
        0.16,
      );
    }
  });
  if (steady) return;
  const r = seed(1917);
  for (let i = 0; i < 32; i++) {
    const p = (t * 0.31 + r()) % 1;
    const a = i + p * p * 1.91;
    const radius = (1 - p) * (0.45 + r() * 1.28);
    const u = x + radius * cos(a),
      v = z + radius * sin(a);
    const y = 1.39 + p * p * 4.45;
    g.box(u, y, v, 0.022, 0.044, 0.029, i % 5 ? steel : warm, a, t);
    if (i % 5 === 0) g.glow(u, y, v, 0.14, rose, 0.53);
  }
}
