// Quarantine's long walk: the wash arch at its door, a rack one suit short, cells welded from this side and pushed at
// from the other, sheeting that did not hold, and the first of what grew through it.
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { spike } from './crystal.ts';
import { along, crown, fitting, mount, over } from './ductMount.ts';
import { abyss, brass, plate, verdigris } from './insignia.ts';
import { black, cold, dark, edge, iron, roomLight, seed, steel, wire } from './kit.ts';
import { vein } from './walkGrowth.ts';
import { markLife, searchMark } from './walkMarks.ts';
import type { Life, Piece } from './walk.ts';
import { gouge, tape } from './walkStamps.ts';

/** The cell whose window something still comes to. */
export const cellZ = 128.4;
const violet = '#b9a4ff',
  suitZ = 171.9,
  washZ = 187,
  farCellZ = 159.9;

function wash(g: G) {
  const s = section(washZ)!,
    top = crown(s);
  for (const side of [-1, 1]) {
    const { sheet, slab, bar } = fitting(g, mount(washZ, side));
    slab(0, 1.92, 0.62, 3.78, 0.2, iron);
    sheet(0, 1.92, 0.44, 3.5, 0.204, dark);
    for (const u of [-0.13, 0.13]) bar(u, 0.5, 0.215, u, 3.3, 0.215, 0.022, violet, 6);
    for (let i = 0; i < 5; i++) {
      bar(0, 0.62 + i * 0.62, 0.18, 0, 0.62 + i * 0.62, 0.222, 0.05, steel, 7);
      bar(0, 0.62 + i * 0.62, 0.222, 0, 0.62 + i * 0.62, 0.227, 0.026, black, 6);
    }
    sheet(0, 0.24, 0.62, 0.2, 0.21, 12);
  }
  g.box(s.x, s.y + top - 0.24, washZ, s.r * 1.62, 0.34, 0.5, iron);
  g.box(s.x, s.y + top - 0.42, washZ, s.r * 1.3, 0.05, 0.34, dark);
  for (const k of [-0.1, 0.1])
    g.rod(
      [s.x - s.r * 0.62, s.y + top - 0.46, washZ + k],
      [s.x + s.r * 0.62, s.y + top - 0.46, washZ + k],
      0.024,
      violet,
      6,
    );
  // Strips of the curtain, torn off at arm's reach.
  const r = seed(1870);
  for (let i = 0; i < 15; i++) {
    const x = ((i - 7) / 7) * s.r * 0.72;
    const foot = 3.39 + r() * 0.42,
      lean = (r() - 0.5) * 0.12;
    const y = s.y + top - 0.4;
    g.quad(
      [x + s.x, y, washZ + 0.28],
      [x + s.x + 0.15, y, washZ + 0.28],
      [x + s.x + 0.13 + lean, s.y + foot, washZ + 0.32],
      [x + s.x + 0.03 + lean, s.y + foot + r() * 0.14, washZ + 0.32],
      i % 3 ? '#4f6c78' : '#5f7f8a',
    );
  }
}

function suits(g: G) {
  const at = mount(suitZ, 1);
  const { sheet, slab, bar } = fitting(g, at);
  slab(0, 2.86, 3.3, 0.14, 0.1, iron);
  sheet(0, 0.3, 3.3, 0.12, 0.05, 12);
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * 0.66;
    bar(u, 2.84, 0.1, u, 2.84, 0.2, 0.02, steel, 5);
    bar(u, 2.84, 0.2, u, 2.9, 0.22, 0.02, steel, 5);
    slab(u, 3.08, 0.3, 0.12, 0.05, dark);
    sheet(u, 3.08, 0.2, 0.03, 0.054, i === 3 ? '#5a2a26' : verdigris);
    if (i === 3) {
      // The gap: paint the hanging suit kept clean, and a glove dropped in a hurry.
      const clean = '#41596c';
      sheet(u, 2.55, 0.27, 0.32, 0.012, clean);
      sheet(u, 1.98, 0.62, 0.76, 0.012, clean);
      for (const k of [-1, 1]) {
        sheet(u + k * 0.27, 1.47, 0.1, 0.3, 0.012, clean);
        sheet(u + k * 0.1, 1.09, 0.17, 1.06, 0.012, clean);
      }
      bar(u - 0.05, 0.035, 0.16, u + 0.1, 0.04, 0.22, 0.045, '#3a3428', 5);
      for (let k = 0; k < 3; k++)
        bar(u + 0.1, 0.04, 0.2 + k * 0.03, u + 0.18, 0.03, 0.2 + k * 0.045, 0.014, '#3a3428', 4);
      continue;
    }
    const cloth = i === 1 ? '#5f5432' : '#6b5f38',
      fold = '#474026';
    slab(u, 2.55, 0.29, 0.34, 0.22, cloth, 0.04);
    sheet(u, 2.56, 0.22, 0.17, 0.226, black);
    sheet(u - 0.05, 2.59, 0.05, 0.07, 0.23, '#7f9fa8');
    slab(u, 1.98, 0.44, 0.78, 0.17, cloth, 0.03);
    sheet(u, 1.98, 0.03, 0.74, 0.175, fold);
    sheet(u, 2.2, 0.24, 0.07, 0.176, '#3a3428');
    for (const k of [-1, 1]) {
      bar(u + k * 0.24, 2.26, 0.1, u + k * 0.28, 1.5, 0.12, 0.062, cloth, 6);
      bar(u + k * 0.28, 1.5, 0.12, u + k * 0.27, 1.34, 0.13, 0.05, '#3a3428', 6);
      bar(u + k * 0.1, 1.62, 0.1, u + k * 0.1, 0.74, 0.11, 0.084, k > 0 ? cloth : fold, 6);
      bar(u + k * 0.1, 0.74, 0.11, u + k * 0.1, 0.56, 0.13, 0.092, '#2b2823', 6);
    }
    for (const y of [1.3, 1.02]) sheet(u, y, 0.36, 0.03, 0.19, fold);
  }
}

/** A cell door: `lit` 0 dark, with its frame, its welds and the dents pushed out from behind it. */
function cell(g: G, z: number, side: number, id: number) {
  const at = mount(z, side);
  const { sheet, slab, bar } = fitting(g, at);
  slab(0, 1.56, 1.86, 2.96, 0.1, iron);
  slab(0, 1.5, 1.42, 2.62, 0.13, plate);
  sheet(0, 2.96, 1.5, 0.13, 0.108, 12);
  slab(0, 2.12, 0.86, 0.46, 0.16, dark);
  sheet(0, 2.12, 0.74, 0.35, 0.164, abyss);
  slab(0.52, 1.36, 0.12, 0.34, 0.19, edge);
  const r = seed(771 + id * 37);
  for (let i = 0; i < 5; i++) {
    const u = (r() - 0.5) * 0.92,
      y = 0.5 + r() * 1.1,
      w = 0.12 + r() * 0.12;
    const tip = at(u, y, 0.225);
    const ring = Array.from({ length: 6 }, (_, k) =>
      at(u + Math.cos(k * 1.047) * w, y + Math.sin(k * 1.047) * w * 1.1, 0.132),
    );
    for (let k = 0; k < 6; k++)
      g.tri(ring[k]!, ring[(k + 1) % 6]!, tip, [edge, iron, dark, plate, steel, '#3f5868'][k]!);
  }
  // Bars welded across it, in no pattern, by someone who would not stop to measure.
  for (const [u0, y0, u1, y1] of [
    [-0.86, 0.72, 0.84, 1.1],
    [-0.84, 1.86, 0.86, 1.62],
    [-0.8, 2.54, 0.82, 2.68],
  ] as const) {
    bar(u0, y0, 0.18, u1, y1, 0.18, 0.045, '#65513e', 4);
    for (const [u, y] of [
      [u0, y0],
      [u1, y1],
    ] as const)
      slab(u, y, 0.16, 0.16, 0.2, '#6b543b');
  }
  sheet(-0.1, 2.12, 0.6, 0.06, 0.168, '#22384a');
}

function sheeting(g: G) {
  for (const [side, z] of [
    [-1, 120.4],
    [1, 119.5],
  ] as const) {
    const { sheet, slab } = fitting(g, mount(z, side));
    slab(0, 3.02, 2.5, 0.07, 0.06, steel);
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) * 0.61;
      sheet(u, 1.7, 0.59, 2.56, 0.035, i % 2 ? '#3d5560' : '#46606b');
      for (const k of [-0.16, 0.1]) sheet(u + k, 1.8, 0.014, 2.2 - i * 0.2, 0.038, '#7393a0');
    }
    for (const y of [0.52, 2.86]) sheet(0, y, 2.5, 0.11, 0.045, tape());
    if (side < 0)
      for (const [k, u] of [-0.62, 0.16, 0.7].entries()) sheet(u, 1.62 + k * 0.21, 0.82, 0.94, 0.05, gouge(k));
  }
  // The strip that came away, hanging from the crown by one corner.
  const p = (dz: number, x: number, y: number) => over(120.6 + dz, x, y);
  const h = crown(section(120.6)!);
  g.quad(p(0.5, -0.4, h - 0.05), p(-0.5, 0.1, h - 0.05), p(-0.2, 0.3, 3.45), p(0.3, -0.1, 3.62), '#5b7985');
  g.quad(p(-0.5, 0.1, h - 0.05), p(-0.9, 0.7, h - 0.05), p(-0.5, 0.62, 3.78), p(-0.2, 0.3, 3.45), '#466070');
}

function roots(g: G) {
  const r = seed(1130);
  vein(g, 1, 117.5, 103.5, 2.9, 0.03, 41);
  vein(g, 1, 114.5, 103.2, 1.8, 0.022, 42);
  vein(g, -1, 111.5, 100.2, 3.1, 0.032, 43);
  for (let i = 0; i < 9; i++) {
    const z = 113.5 - i * 1.1,
      s = section(z)!;
    const [x, y] = along(z, i % 3 ? 1 : -1, crown(s) - 0.4, 0.2);
    spike(g, x, y, z, -(0.18 + r() * (0.1 + i * 0.045)), 0.05 + i * 0.006, (i % 3 ? -1 : 1) * r() * 0.3, r() * 0.2, r);
  }
  // A roof panel down on its hinges, and what pushed it.
  const a = over(107.4, -1.1, 4.5),
    b = over(105.6, 0.5, 3.52);
  g.quad(a, [a[0] + 1.5, a[1] + 0.05, a[2] + 0.1], [b[0] + 1.3, b[1] + 0.24, b[2]], b, plate);
  g.quad(a, [a[0] + 1.5, a[1] + 0.02, a[2] + 0.1], [b[0] + 1.3, b[1] + 0.2, b[2]], [b[0], b[1] - 0.04, b[2]], iron);
  for (let i = 0; i < 4; i++)
    wire(
      g,
      [
        over(107.2 - i * 0.2, -0.8 + i * 0.4, 4.6),
        over(106.6, -0.6 + i * 0.42, 4.1 - i * 0.06),
        over(105.7 - i * 0.12, 0.1 + i * 0.36, 3.56),
      ],
      0.02,
      i % 2 ? black : brass,
    );
}

export const quarantine: readonly Piece[] = [
  { z: washZ, draw: wash },
  { z: suitZ, draw: suits },
  { z: farCellZ, draw: (g) => cell(g, farCellZ, -1, 0) },
  { z: cellZ, draw: (g) => cell(g, cellZ, 1, 1) },
  { z: 120.6, draw: sheeting },
  { z: 110, draw: roots },
  { z: 84.2, draw: (g) => searchMark(g, 84.2, -1, 1) },
];

/** The wash lamps trying to strike, one visor left lit, and the cells' alarms. */
export const quarantineLife: Life = (g, t, _far, steady) => {
  const near = (z: number, r: number) => Math.abs(g.cam.z - z) < r;
  if (near(washZ, 14)) {
    const s = section(washZ)!;
    // The lamps strike, hold, and drop out once every few seconds.
    const beat = t % 4.3;
    const strike = steady ? 0.6 : beat < 0.5 ? (Math.sin(beat * 25) > 0.1 ? 0.8 : 0.14) : beat > 3.9 ? 0.12 : 0.62;
    for (const side of [-1, 1])
      for (const y of [0.9, 1.9, 2.9]) g.glow(...along(washZ, side, y, 0.32), 0.95, violet, 0.3 * strike);
    g.glow(s.x, s.y + crown(s) - 0.55, washZ, 1.9, violet, 0.3 * strike);
    roomLight(g, s.x, s.y + 3, washZ, violet, 0.55 * strike * Math.max(0, 1 - Math.abs(g.cam.z - washZ) / 3.4), 5);
  }
  if (near(suitZ, 12)) {
    const at = mount(suitZ, 1);
    const flick = steady ? 0.7 : 0.62 + 0.3 * Math.sin(t * 2.7) * Math.sin(t * 9.1);
    g.glow(...at(-1.32, 2.56, 0.27), 0.5, cold, 0.55 * flick);
    g.quad(at(-1.41, 2.6, 0.232), at(-1.23, 2.6, 0.232), at(-1.23, 2.54, 0.232), at(-1.41, 2.54, 0.232), cold);
  }
  for (const [z, side] of [
    [farCellZ, -1],
    [cellZ, 1],
  ] as const)
    if (near(z, 14)) {
      const on = steady ? 0.6 : Math.max(0, Math.sin(t * 2.2 + z)) ** 2;
      const [x, y, w]: Point = mount(z, side)(0.52, 1.46, 0.24);
      g.glow(x, y, w, 0.5, '#ff5a43', 0.24 + 0.5 * on);
    }
  markLife(g, 84.2, -1, 0.7, t);
};
