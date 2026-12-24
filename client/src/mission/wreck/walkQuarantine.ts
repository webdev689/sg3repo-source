// Quarantine's long walk: the wash arch at its door, a rack one suit short, a warning half scrubbed off, cells welded
// from this side and pushed at from the other, an isolator breathing out, sheeting that did not hold, the first of what
// grew through it, and a rack of samples.
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { spike } from './crystal.ts';
import { along, crown, deckMark, fitting, mount, mural, over, type OnWall } from './ductMount.ts';
import { abyss, bone, brass, plate, verdigris } from './insignia.ts';
import { black, cold, dark, edge, iron, roomLight, seed, steel, wire } from './kit.ts';
import { vein } from './walkGrowth.ts';
import { markLife, searchMark } from './walkMarks.ts';
import type { Life, Piece } from './walk.ts';
import { dent, loft, type Ring } from './walkShapes.ts';
import { gouge, isoMark, puddle, tape } from './walkStamps.ts';

/** The cell whose window something still comes to. */
export const cellZ = 128.4;
const violet = '#b9a4ff',
  suitZ = 171.9,
  washZ = 187,
  farCellZ = 159.9,
  warnZ = 164.2;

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
    hung(g, at, u, i);
  }
}

/** One suit on its hook: hood, chest, sleeves and legs with nobody in them, each sagging its own way. */
function hung(g: G, at: OnWall, u: number, i: number) {
  const { sheet, bar } = fitting(g, at);
  const cloth = ['#75683d', '#665a35', '#706339', '', '#7a6c42'][i]!,
    rubber = '#3a3428';
  const lean = [0.05, -0.07, 0.03, 0, -0.04][i]!;
  // Everything below the hook hangs a little to one side.
  const x = (y: number) => u + lean * (2.84 - y) * 0.6;
  const body = (rows: readonly (readonly [number, number, number, number])[], c: string, n = 8) =>
    loft(
      g,
      at,
      rows.map(([k, y, w, deep]): Ring => [x(y) + k, y, 0.115, w, deep]),
      c,
      n,
    );
  body(
    [
      [0, 2.82, 0.04, 0.04],
      [0, 2.75, 0.13, 0.085],
      [0, 2.6, 0.165, 0.105],
      [0, 2.45, 0.15, 0.1],
      [0, 2.36, 0.11, 0.08],
    ],
    cloth,
  );
  body(
    [
      [0, 2.38, 0.12, 0.08],
      [0, 2.3, 0.25, 0.09],
      [0, 2.08, 0.245, 0.105],
      [0, 1.86, 0.215, 0.085],
      [0, 1.76, 0.225, 0.1],
      [0, 1.6, 0.2, 0.08],
    ],
    cloth,
  );
  for (const k of [-1, 1]) {
    // Bellows at the elbow and the knee, and a cuff that is wider than the hand it was cut for.
    const bent = i === 4 && k < 0 ? 0.09 : 0;
    body(
      [
        [k * 0.235, 2.3, 0.05, 0.05],
        [k * 0.285, 2.16, 0.07, 0.065],
        [k * 0.295, 1.95, 0.06, 0.055],
        [k * 0.3, 1.9, 0.074, 0.07],
        [k * (0.3 - bent), 1.85, 0.058, 0.055],
        [k * (0.29 - bent), 1.58, 0.062, 0.06],
      ],
      cloth,
      6,
    );
    body(
      [
        [k * (0.29 - bent), 1.6, 0.075, 0.07],
        [k * (0.29 - bent), 1.52, 0.055, 0.055],
        [k * (0.285 - bent), 1.38, 0.05, 0.03],
        [k * (0.27 - bent), 1.27, 0.03, 0.02],
      ],
      rubber,
      6,
    );
    body(
      [
        [k * 0.1, 1.66, 0.105, 0.085],
        [k * 0.115, 1.3, 0.09, 0.075],
        [k * 0.12, 1.12, 0.105, 0.09],
        [k * 0.12, 1.05, 0.08, 0.07],
        [k * 0.125, 0.98, 0.1, 0.085],
        [k * 0.125, 0.72, 0.08, 0.07],
      ],
      k * lean > 0 ? '#5a5030' : cloth,
      6,
    );
    body(
      [
        [k * 0.125, 0.78, 0.095, 0.085],
        [k * 0.125, 0.62, 0.075, 0.075],
        [k * 0.135, 0.54, 0.085, 0.11],
        [k * 0.135, 0.47, 0.085, 0.11],
      ],
      '#2b2823',
      6,
    );
  }
  sheet(x(2.6), 2.6, 0.21, 0.13, 0.228, black);
  sheet(x(2.6), 2.6, 0.25, 0.17, 0.224, rubber);
  sheet(x(2.6) - 0.05, 2.625, 0.06, 0.035, 0.231, '#7f9fa8');
  sheet(x(1.78), 1.78, 0.34, 0.05, 0.226, rubber);
  sheet(x(2.08) + 0.1, 2.14, 0.09, 0.07, 0.224, i % 2 ? '#8d3f33' : verdigris);
  bar(x(2.1) - 0.1, 2.06, 0.21, x(2.1) - 0.1, 2.06, 0.236, 0.036, steel, 7);
  wire(g, [at(x(2.46) - 0.07, 2.46, 0.21), at(x(2.3) - 0.17, 2.28, 0.22), at(x(2.1) - 0.1, 2.08, 0.225)], 0.017, black);
  // One was cut open from the collar down, by someone who could not wait for the zip.
  if (i !== 1) return;
  g.tri(at(x(2.26) - 0.03, 2.28, 0.232), at(x(1.95) + 0.07, 1.98, 0.232), at(x(1.6), 1.62, 0.226), '#17130f');
  g.tri(at(x(2.26) - 0.03, 2.28, 0.232), at(x(1.95) - 0.05, 1.92, 0.232), at(x(1.6), 1.62, 0.226), '#2c1417');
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
  for (let i = 0; i < 6; i++) dent(g, at, (r() - 0.5) * 0.9, 0.55 + r() * 1.05, 0.13 + r() * 0.13, 0.132, plate);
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
      for (const [k, u] of [-0.62, 0.16, 0.7].entries())
        sheet(u, 1.62 + k * 0.21, 0.82, 0.94, 0.05 + k * 0.002, gouge(k));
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

/** The warning painted on the bend, and the bucket of whoever was told to take it off again. */
function warning(g: G) {
  mural(g, isoMark(), warnZ, -1, 2.02, 2.3, 2.3);
  const at = mount(warnZ - 1.05, -1);
  loft(
    g,
    at,
    [
      [0, 0.34, 0.2, 0.15, 0.13],
      [0, 0.03, 0.2, 0.11, 0.1],
    ],
    '#6a7d80',
    9,
  );
  loft(
    g,
    at,
    [
      [0, 0.345, 0.2, 0.13, 0.11],
      [0, 0.34, 0.2, 0.13, 0.11],
    ],
    '#2b2320',
    9,
  );
  wire(g, [at(-0.15, 0.33, 0.2), at(-0.1, 0.15, 0.33), at(0.1, 0.14, 0.33), at(0.15, 0.33, 0.2)], 0.008, steel);
  const { bar } = fitting(g, at);
  bar(0.02, 0.3, 0.17, 0.3, 1.42, 0.05, 0.016, '#8a6f4c', 5);
  deckMark(g, puddle(1), -section(warnZ - 1.4)!.r + 0.75, warnZ - 1.4, 1, 0.7, 0.5);
}

const portsZ = 135.6,
  ports = [-1.05, -0.35, 0.35, 1.05];

/** An isolator's window over its glove ports. The pressure is on the wrong side now, and has pushed the gloves out. */
function isolator(g: G) {
  const at = mount(portsZ, -1);
  const { sheet, slab, disc } = fitting(g, at);
  slab(0, 1.86, 3, 1.86, 0.06, iron);
  sheet(0, 2.86, 3, 0.1, 0.064, 12);
  slab(0, 2.3, 2.72, 0.66, 0.085, dark);
  sheet(0, 2.3, 2.6, 0.55, 0.088, '#122430');
  // What fogged the glass from inside was wiped away once, in an arc.
  for (let i = 0; i < 9; i++) sheet(-0.62 + i * 0.1, 2.24 + 0.13 * Math.sin(i * 0.38), 0.09, 0.17, 0.09, '#24424c');
  for (const u of [-0.66, 0.66]) sheet(u, 2.3, 0.05, 0.6, 0.092, edge);
  for (const u of ports) {
    disc(u, 1.42, 0.21, 0.1, steel, 0.06, 12);
    disc(u, 1.42, 0.16, 0.104, black, 0.09, 12);
    sheet(u, 1.72, 0.18, 0.06, 0.066, brass);
  }
}

/** The gloves, breathing with what is left of the pressure. The third is held open, as a hand would hold it. */
function gloves(g: G, t: number) {
  const at = mount(portsZ, -1);
  for (const [i, u] of ports.entries()) {
    if (i === 1) continue;
    const swell = 1 + 0.09 * Math.sin(t * 1.15 + i * 0.4),
      held = i === 2;
    const x = (y: number) => u + (1.42 - y) * [0.05, 0, -0.03, 0.09][i]!;
    const rows = [
      [1.5, 0.12, 0.07],
      [1.36, 0.125, 0.085],
      [1.14, 0.075, 0.065],
      [0.96, held ? 0.085 : 0.06, 0.055],
      [0.84, held ? 0.09 : 0.055, held ? 0.05 : 0.025],
    ] as const;
    loft(
      g,
      at,
      rows.map(([y, w, deep]): Ring => [x(y), y, 0.14, w * swell, deep * swell]),
      '#77705f',
      7,
    );
    for (let k = 0; k < 4; k++) {
      const f = (k - 1.5) * (held ? 0.05 : 0.028);
      const long = held ? 0.13 + 0.015 * Math.sin(t * 1.15 + k) : 0.12 - k * 0.012;
      const tip = at(x(0.8) + f * (held ? 1.5 : 1), 0.84 - long, held ? 0.19 : 0.14);
      g.rod(at(x(0.84) + f, 0.85, 0.14), tip, held ? 0.02 : 0.016, k % 2 ? '#6b6556' : '#777060', 5);
    }
  }
}

const rackZ = 91.1;

/** Samples nobody came back for. One of them did not wait. */
function samples(g: G) {
  const at = mount(rackZ, 1);
  const { sheet, slab } = fitting(g, at);
  slab(0, 1.6, 2.04, 2.1, 0.04, dark);
  sheet(0, 2.72, 1.9, 0.1, 0.05, 12);
  const r = seed(911);
  for (const [row, y] of [0.72, 1.36, 2].entries()) {
    slab(0, y - 0.03, 2.04, 0.06, 0.23, iron);
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) * 0.48;
      if (row === 2 && i === 0) continue;
      const broken = row === 1 && i === 2;
      const can = (y0: number, y1: number, w: number, c: string) =>
        loft(
          g,
          at,
          [
            [u, y + y1, 0.125, w, w * 0.82],
            [u, y + y0, 0.125, w, w * 0.82],
          ],
          c,
          8,
        );
      can(0, 0.08, 0.125, steel);
      can(0.08, 0.36, 0.105, broken ? '#1a1519' : '#54456a');
      if (!broken) can(0.36, 0.45, 0.125, steel);
      if (!broken) {
        sheet(u, y + 0.22, 0.09, 0.12, 0.216, bone);
        sheet(u, y + 0.24, 0.06, 0.015, 0.219, black);
        continue;
      }
      for (let k = 0; k < 7; k++) {
        const p = at(u + (r() - 0.5) * 0.12, y + 0.2 + r() * 0.12, 0.13);
        spike(g, ...p, 0.12 + r() * 0.16, 0.035, (r() - 0.5) * 0.12, (r() - 0.5) * 0.16, r);
      }
    }
  }
}

export const quarantine: readonly Piece[] = [
  { z: washZ, draw: wash },
  { z: suitZ, draw: suits },
  { z: warnZ, draw: warning },
  { z: farCellZ, draw: (g) => cell(g, farCellZ, -1, 0) },
  { z: portsZ, draw: isolator },
  { z: cellZ, draw: (g) => cell(g, cellZ, 1, 1) },
  { z: 120.6, draw: sheeting },
  { z: 110, draw: roots },
  { z: rackZ, draw: samples },
  { z: 84.2, draw: (g) => searchMark(g, 84.2, -1, 1) },
];

/** The wash lamps trying to strike, one visor left lit, the cells' alarms, and the gloves breathing. */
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
    g.glow(...at(-1.31, 2.6, 0.27), 0.5, cold, 0.55 * flick);
    g.quad(at(-1.4, 2.65, 0.233), at(-1.22, 2.65, 0.233), at(-1.22, 2.57, 0.233), at(-1.4, 2.57, 0.233), cold);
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
  if (near(portsZ, 13)) {
    gloves(g, t);
    g.glow(...mount(portsZ, -1)(0.35, 2.3, 0.2), 1.5, violet, 0.13);
  }
  if (near(rackZ, 13))
    for (const [u, y] of [
      [-0.72, 0.94],
      [0.24, 2.22],
      [0.72, 1.58],
    ] as const)
      g.glow(...mount(rackZ, 1)(u, y, 0.25), 0.5, violet, 0.3 + 0.06 * Math.sin(t * 1.3 + u * 5));
  markLife(g, 84.2, -1, 0.7, t);
};
