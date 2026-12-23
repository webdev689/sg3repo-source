// The Ossuary's long walk: lamps kept at its door, the ship's dead filed in the wall, cloth hung under the crown, the
// search team's last mark, the names of the dead, a row of helmets, and from the torn deck on, growth that beats toward
// the vault.
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { spike } from './crystal.ts';
import { along, crown, deckMark, fitting, mount, over } from './ductMount.ts';
import { bone, brass, mark, plate } from './insignia.ts';
import { black, copper, dark, edge, iron, rope, seed, steel, tint, warm, wire } from './kit.ts';
import { stamp } from './stamps.ts';
import { pulse, vein } from './walkGrowth.ts';
import { markLife, searchMark } from './walkMarks.ts';
import type { Life, Piece } from './walk.ts';
import { loft } from './walkShapes.ts';
import { gouge, names, puddle } from './walkStamps.ts';

interface Flame {
  readonly z: number;
  readonly side: number;
  readonly u: number;
  readonly y: number;
}

/** A shelf of lamps: `rows` of `[y, count]` with every wick's height, and which still burn. */
function shelf(z: number, side: number, rows: readonly (readonly [number, number])[], key: number) {
  const random = seed(key);
  return rows.flatMap(([y, n]) =>
    Array.from({ length: n }, (_, i) => ({
      z,
      side,
      u: (i - (n - 1) / 2) * 0.27 + (random() - 0.5) * 0.09,
      foot: y,
      y: y + 0.09 + random() * 0.17,
      lit: random() > 0.3,
    })),
  );
}
const doorway = [
  ...shelf(
    60,
    -1,
    [
      [1.02, 5],
      [1.62, 4],
    ],
    601,
  ),
  ...shelf(
    60,
    1,
    [
      [1.02, 5],
      [1.62, 4],
    ],
    602,
  ),
];
const wall = shelf(
  31.9,
  1,
  [
    [0.72, 8],
    [1.24, 9],
    [1.78, 7],
    [2.3, 5],
  ],
  311,
);
const lamps: readonly Flame[] = [...doorway, ...wall].filter((lamp) => lamp.lit);

function candles(g: G, z: number, side: number, wide: number, set: ReturnType<typeof shelf>) {
  const at = mount(z, side);
  const { sheet, slab, bar } = fitting(g, at);
  for (const y of new Set(set.map((lamp) => lamp.foot))) {
    slab(0, y - 0.03, wide, 0.06, 0.24, '#4a3b2c');
    sheet(0, y - 0.1, wide * 0.94, 0.05, 0.05, brass);
  }
  for (const [i, lamp] of set.entries()) {
    if (lamp.side !== side) continue;
    const c = i % 5 === 0 ? '#8a6f52' : '#c3b08c';
    bar(lamp.u, lamp.foot, 0.14, lamp.u, lamp.y, 0.14, 0.036, c, 6);
    bar(lamp.u, lamp.foot, 0.14, lamp.u, lamp.foot + 0.016, 0.14, 0.06, '#9c8867', 7);
    bar(lamp.u, lamp.y, 0.14, lamp.u, lamp.y + 0.025, 0.14, 0.006, black, 3);
    // Wax over the shelf's lip, and smoke that has been climbing this paint for a long time.
    if (i % 2 === 0)
      bar(lamp.u + 0.03, lamp.foot, 0.235, lamp.u + 0.03, lamp.foot - 0.07 - (i % 5) * 0.03, 0.238, 0.014, c, 5);
    sheet(lamp.u, lamp.y + 0.26, 0.05, 0.34, 0.012, '#1d2028');
  }
}

function threshold(g: G) {
  for (const side of [-1, 1]) {
    candles(g, 60, side, 1.6, doorway);
    const at = mount(60, side);
    const { slab } = fitting(g, at);
    slab(0, 2.52, 0.86, 0.94, 0.05, dark);
    mark((x, y, X, Y, w, c) =>
      g.rod(at(x * 0.34, 2.52 + y * 0.4, 0.075), at(X * 0.34, 2.52 + Y * 0.4, 0.075), w * 0.17, c, 5),
    );
  }
}

function niches(g: G) {
  for (const side of [-1, 1]) {
    const z = 47.9;
    const at = mount(z, side);
    const { sheet, slab, bar } = fitting(g, at);
    slab(0, 1.88, 3.5, 2.9, 0.04, dark);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const u = (i - 1) * 1.14,
          y = 0.98 + j * 0.92;
        const open = side > 0 ? i === 1 && j === 1 : i === 0 && j === 0;
        slab(u, y, 1.06, 0.84, 0.08, i === j ? '#51483d' : '#475059');
        if (open) {
          // Drawn out a hand's width, and never pushed home.
          sheet(u, y, 0.92, 0.7, 0.084, black);
          slab(u, y - 0.31, 0.88, 0.05, 0.235, iron);
          // Feet first, wrapped and tied. Whoever drew it out folded the cloth back over.
          for (const k of [-0.115, 0.115])
            loft(
              g,
              at,
              [
                [u + k * 0.86, y - 0.02, 0.13, 0.035, 0.03],
                [u + k * 0.9, y - 0.05, 0.13, 0.075, 0.07],
                [u + k, y - 0.13, 0.12, 0.105, 0.1],
                [u + k * 1.25, y - 0.23, 0.115, 0.13, 0.105],
                [u + k * 1.9, y - 0.285, 0.11, 0.2, 0.11],
              ],
              k < 0 ? '#6f6751' : '#645d49',
              10,
            );
          for (const h of [0.15, 0.2]) bar(u - 0.24, y - h, 0.19, u + 0.24, y - h + 0.02, 0.19, 0.012, '#3f3024', 4);
          sheet(u + 0.02, y - 0.22, 0.05, 0.08, 0.232, bone);
          continue;
        }
        slab(u, y, 0.88, 0.66, 0.12, i === j ? '#6b5a43' : plate);
        sheet(u, y + 0.1, 0.4, 0.15, 0.124, brass);
        for (const k of [0.13, 0.08]) sheet(u, y + k, 0.28, 0.014, 0.127, '#4a3a2a');
        bar(u - 0.1, y - 0.18, 0.15, u + 0.1, y - 0.18, 0.15, 0.018, steel, 5);
        // A cord and a tag on the ones that somebody came back to.
        if ((i + j * 2 + (side > 0 ? 1 : 0)) % 3 === 0) {
          wire(g, [at(u - 0.05, y - 0.19, 0.17), at(u, y - 0.32, 0.18), at(u + 0.05, y - 0.19, 0.17)], 0.007, copper);
          sheet(u, y - 0.35, 0.05, 0.085, 0.18, bone);
        }
      }
  }
}

const cloths = [
  [54.6, 0.1, 5],
  [51.2, -0.3, 6],
  [36.4, 0.5, 6],
  [33.2, -0.7, 5],
  [29.4, 0.4, 6],
] as const;

function hangers(g: G) {
  for (const [z, x] of cloths) {
    const h = crown(section(z)!) - 0.09;
    g.rod(over(z, x - 0.72, h), over(z, x + 0.72, h), 0.03, brass, 6);
    for (const k of [-0.6, 0.6]) g.rod(over(z, x + k, h), over(z, x + k, h + 0.12), 0.016, iron, 4);
  }
}

function last(g: G) {
  searchMark(g, 39.6, 1, 2);
  deckMark(g, stamp(1), 1.15, 38.6, 1.5, 1.2, 0.8);
}

const course = [
  [-1, -5, -47.6, 2.5, 0.05, 11],
  [-1, -9, -47.4, 1.55, 0.035, 12],
  [1, -7, -47.6, 2.75, 0.052, 13],
  [1, -14, -47.3, 1.5, 0.038, 14],
] as const;

function growth(g: G, from: number, to: number) {
  const random = seed(Math.floor(from * 13 + 400));
  for (const [side, z0, z1, y, r, id] of course) {
    // Each stretch draws its own share, on one unbroken course.
    if (z0 <= to || z1 >= from) continue;
    vein(g, side, Math.min(z0, from), Math.max(z1, to), y, r, id);
  }
  for (let z = from - 0.9; z > to + 0.4; z -= 2.3) {
    if (z > -11.5) continue;
    const s = section(z)!,
      h = crown(s);
    // A rib of it over the crown, thicker on each step toward the vault.
    const thick = 0.045 + Math.min(1, (-11 - z) / 36) * 0.075;
    const sag = random() * 0.12;
    const path = [
      along(z, -1, 2.2 + random() * 0.4, 0.09),
      along(z - 0.12, -1, 3.45, 0.13),
      over(z - 0.2, -s.r * 0.52, h - 0.16),
      over(z - 0.1, 0, h - 0.2 - sag),
      over(z + 0.12, s.r * 0.55, h - 0.15),
      along(z + 0.06, 1, 3.45, 0.13),
      along(z, 1, 2.1 + random() * 0.5, 0.09),
    ];
    rope(g, path, thick, random() < 0.5 ? '#5c1f2d' : '#481826', 5);
    for (let i = 0; i < 4; i++) {
      const x = (random() - 0.5) * s.r * 1.1,
        fall = Math.min(h - 0.2 - 3.55, 0.16 + random() * 0.8);
      spike(
        g,
        ...over(z, x, h - 0.16),
        -fall,
        0.05 + thick * 0.55,
        random() * 0.3 - 0.15,
        random() * 0.3 - 0.15,
        random,
      );
    }
    const foot = along(z, random() < 0.5 ? -1 : 1, 0.02, 0.18);
    for (let i = 0; i < 3; i++)
      spike(g, foot[0], foot[1], foot[2] + i * 0.2 - 0.2, 0.2 + random() * 0.55, 0.06, 0, random() * 0.2, random);
  }
}

function burst(g: G) {
  // A funeral door, opened from the inside.
  const z = -28.2;
  const at = mount(z, 1);
  const { sheet, slab, bar } = fitting(g, at);
  slab(0, 1.72, 2.3, 3.16, 0.07, iron);
  sheet(0, 1.66, 1.82, 2.86, 0.074, '#0a0d14');
  for (const k of [-1, 1]) {
    bar(k * 1.0, 0.1, 0.12, k * 1.0, 3.2, 0.12, 0.06, '#6b563f', 6);
    // Each leaf folded back against its own hinge.
    const leaf = (y: number, f: number, d: number) => at(k * (0.93 - f), y, d);
    // The free edge tore rather than bent, in teeth as long as a hand.
    const torn = seed(290 + k);
    const lip = Array.from({ length: 12 }, (_, i) => {
      const y = 0.3 + (i * 2.6) / 11;
      return leaf(y, 0.3 + 0.24 * Math.sin((i * Math.PI) / 11) + (i % 2 ? 0.13 : 0) * torn(), 0.2 + 0.04 * torn());
    });
    for (let i = 1; i < 12; i++) {
      const [y0, y1] = [0.2 + ((i - 1) * 2.82) / 11, 0.2 + (i * 2.82) / 11];
      g.quad(leaf(y0, 0, 0.12), leaf(y1, 0, 0.12), lip[i]!, lip[i - 1]!, i % 3 ? plate : tint(plate, 0.86));
      g.rod(lip[i - 1]!, lip[i]!, 0.012, edge, 4);
    }
    for (const y of [0.6, 1.66, 2.72]) bar(k * 0.94, y - 0.1, 0.14, k * 0.94, y + 0.1, 0.14, 0.05, steel, 6);
  }
  slab(0, 3.25, 2.36, 0.16, 0.17, dark);
  sheet(0, 3.25, 1.2, 0.04, 0.174, copper);
  sheet(-0.62, 1.5, 0.7, 1.1, 0.246, gouge(1));
  const r = seed(2960);
  for (let i = 0; i < 12; i++) {
    const p = at((r() - 0.5) * 1.5, 0.16 + r() * 2.7, 0.08);
    const low = p[1] - section(p[2])!.y < 0.9;
    spike(g, ...p, 0.12 + r() * (low ? 0.4 : 0.2), 0.05, -0.1 * r(), (r() - 0.5) * 0.3, r);
  }
}

const namesZ = 36,
  helmetZ = -4;

/** The names of the drawers' dead, and of the ones there was no drawer for. */
function roll(g: G) {
  const { sheet, slab, bar } = fitting(g, mount(namesZ, 1));
  slab(0, 1.92, 3.3, 2.06, 0.06, iron);
  sheet(0, 1.92, 3.14, 1.83, 0.064, names());
  slab(0, 3.02, 2.2, 0.09, 0.2, dark);
  sheet(0, 2.97, 2.06, 0.03, 0.203, warm);
  slab(0, 0.84, 3.3, 0.07, 0.24, '#4a3b2c');
  // The tool it was cut with, under the last name.
  bar(1.02, 0.9, 0.15, 1.24, 0.9, 0.19, 0.016, steel, 5);
  bar(1.24, 0.9, 0.19, 1.36, 0.9, 0.21, 0.026, '#7a5b3a', 6);
}

const helmets = [-2.3, -1.62, -0.95, -0.27, 0.42, 1.78];

/** Helmets set down along the wall, one gap in the row, all of them facing the way the growth came. */
function row(g: G) {
  const at = mount(helmetZ, -1);
  const { sheet, bar } = fitting(g, at);
  for (const [i, u] of helmets.entries()) {
    const c = ['#5d6c74', '#6d5c46', '#4f5f69'][i % 3]!;
    loft(
      g,
      at,
      [
        [u, 0.36, 0.24, 0.05, 0.05],
        [u, 0.33, 0.24, 0.115, 0.12],
        [u, 0.23, 0.24, 0.155, 0.165],
        [u, 0.1, 0.24, 0.15, 0.16],
        [u, 0.03, 0.24, 0.12, 0.13],
      ],
      c,
      10,
    );
    sheet(u, 0.2, 0.2, 0.1, 0.412, i === 3 ? '#0d141a' : '#24424c');
    sheet(u - 0.04, 0.225, 0.07, 0.02, 0.415, i === 3 ? steel : '#7fa3a6');
    bar(u + 0.15, 0.25, 0.27, u + 0.15, 0.25, 0.36, 0.024, dark, 6);
    if (i % 2) sheet(u, 0.31, 0.03, 0.05, 0.36, copper);
  }
}

export const ossuary: readonly Piece[] = [
  { z: 60, draw: threshold },
  { z: 47.9, draw: niches },
  { z: 45, draw: hangers },
  { z: 39.6, draw: last },
  { z: namesZ, draw: roll },
  { z: 31.9, draw: (g) => candles(g, 31.9, 1, 2.6, wall) },
  { z: 31.4, draw: (g) => deckMark(g, puddle(1), 1.7, 31.4, 0.9, 0.7, 0.4) },
  { z: helmetZ, draw: row },
  { z: -8, draw: (g) => growth(g, -5, -18) },
  { z: -20, draw: (g) => growth(g, -18, -32) },
  { z: -28.2, draw: burst },
  { z: -36, draw: (g) => growth(g, -32, -47.8) },
];

/** Seconds between two beats of the pulse. */
const period = 2.3;

/** Flames, the cloth, the pulse in the veins, and grit shaken out of the crown on each beat near the vault. */
export const ossuaryLife: Life = (g, t, far, steady) => {
  for (const [i, lamp] of lamps.entries()) {
    if (Math.abs(g.cam.z - lamp.z) > 17) continue;
    const at = mount(lamp.z, lamp.side);
    const f = steady ? 0 : 0.5 * Math.sin(t * (5.2 + (i % 5)) + i * 2.1) + 0.5 * Math.sin(t * 2.3 + i);
    const lean = 0.008 * f,
      high = 0.07 + 0.012 * f;
    const y = lamp.y + 0.02;
    g.tri(at(lamp.u - 0.016, y, 0.14), at(lamp.u + 0.016, y, 0.14), at(lamp.u + lean, y + high, 0.14), '#ffe9b0');
    g.glow(...at(lamp.u, y + 0.03, 0.17), 0.34, warm, 0.5 + 0.08 * f);
    if (i % 3 === 0) g.glow(...at(lamp.u, y + 0.1, 0.25), 1.35, '#ff9a4c', 0.15 + 0.02 * f);
  }
  for (const [i, [z, x, id]] of cloths.entries()) {
    if (Math.abs(g.cam.z - z) > 18) continue;
    const s = section(z)!,
      h = crown(s) - 0.1;
    const sway = 0.09 * Math.sin(t * 0.8 + i * 1.7);
    const p = (k: number, y: number, d: number): Point => [s.x + x + k, s.y + y, z + d];
    g.tile(stamp(id), p(-0.56, h, 0), p(0.56, h, 0), p(0.56, 3.4, sway), p(-0.56, 3.4, sway * 0.7));
  }
  markLife(g, 39.6, 1, 0.42, t);
  if (Math.abs(g.cam.z - namesZ) < 15) g.glow(...mount(namesZ, 1)(0, 2.7, 0.24), 1.9, warm, 0.2);
  // One helmet's lamp has not run down.
  if (Math.abs(g.cam.z - helmetZ) < 17) {
    const low = 0.5 + 0.12 * Math.sin(t * 1.9) * Math.sin(t * 0.6);
    const at = mount(helmetZ, -1);
    g.glow(...at(helmets[5]! + 0.15, 0.25, 0.4), 0.4, warm, low);
    g.glow(...at(helmets[5]! + 0.15, 0.2, 0.75), 1.5, warm, 0.3 * low);
  }
  if (g.cam.z > 14) return;
  const beat = steady ? 0.62 : (t % (period * 3)) / (period * 3);
  for (const [side, z0, z1, y, r, id] of course)
    for (let k = 0; k < 3; k++) pulse(g, side, z0, z1, y, r, id, (beat + k / 3) % 1);
  if (steady || far > -18) return;
  // Grit falls a moment after the beat, from the same few seams.
  const age = t % period;
  for (let i = 0; i < 26; i++) {
    const r = seed(i * 77 + 5);
    const z = -20 - r() * 27,
      born = r() * 0.35,
      u = age - born;
    if (u < 0 || u > 1.1 || Math.abs(g.cam.z - z) > 15) continue;
    const s = section(z)!,
      top = s.y + crown(s) - 0.2;
    const y = top - 3.1 * u * u - 0.4 * u;
    if (y < s.y + 0.03) continue;
    const x = s.x + (r() - 0.5) * s.r * 1.4;
    g.tri([x, y, z], [x + 0.022, y + 0.05, z], [x - 0.012, y + 0.07, z + 0.02], i % 3 ? '#8c8478' : '#a4483f');
  }
};
