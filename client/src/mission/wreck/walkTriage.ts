// Triage's long walk, berth to intake: the ward as its last shift left it. A bed's curtain, stretchers still racked, a
// tag board, drips on their rail, seats with a blanket, one chest on three films, a stretcher hanging cut on its hoist,
// the hands that climbed to a vent, and the beds that had barred the hatch.
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { along, crown, deckMark, fitting, mount, mural, over } from './ductMount.ts';
import { brass, plate, verdigris } from './insignia.ts';
import { black, cold, copper, dark, edge, iron, roomLight, seed, steel, warm, wire } from './kit.ts';
import type { Life, Piece } from './walk.ts';
import { markLife, searchMark } from './walkMarks.ts';
import { drag, film, hand, tagBoard, tagColour, tally, wardCross } from './walkStamps.ts';

const canvas = '#5b6760',
  strap = '#633f39',
  foil = ['#8d7a49', '#b09a5f', '#6d5c35', '#9c8852'];

const phoneZ = 399.4,
  hoistZ = 335.2,
  lockerZ = 331.03,
  seatZ = 352.4,
  curtainZ = 408.2,
  filmZ = 343.5,
  bedZ = 308.2;

/** The ship's telephone, off its hook. The handset hangs live, in `triageLife`. */
function phone(g: G) {
  const { sheet, slab } = fitting(g, mount(phoneZ, -1));
  slab(0, 1.72, 0.44, 0.62, 0.1, iron);
  sheet(0, 1.86, 0.32, 0.2, 0.104, black);
  sheet(0, 1.86, 0.27, 0.15, 0.106, '#1d3a3d');
  for (let i = 0; i < 9; i++) sheet(((i % 3) - 1) * 0.08, 1.67 - Math.floor(i / 3) * 0.07, 0.05, 0.04, 0.108, steel);
  for (const y of [1.6, 1.86]) slab(-0.31, y, 0.12, 0.05, 0.13, edge);
  sheet(0, 2.09, 0.44, 0.05, 0.104, brass);
}

function litters(g: G) {
  const { sheet, slab, bar } = fitting(g, mount(364.4, 1));
  for (const y of [0.72, 2.62]) slab(0, y, 2.78, 0.11, 0.09, iron);
  slab(0, 3.02, 2.1, 0.2, 0.06, dark);
  sheet(0, 3.02, 1.94, 0.05, 0.064, verdigris);
  for (let i = 0; i < 4; i++) {
    const u = (i - 1.5) * 0.68;
    if (i === 2) {
      // The missing one: clean paint where it hung, and its two straps left loose.
      sheet(u, 1.66, 0.42, 1.76, 0.012, '#4b6577');
      for (const k of [-1, 1]) {
        slab(u + k * 0.17, 2.52, 0.07, 0.07, 0.15, steel);
        wire(
          g,
          [2.5, 2.2, 1.9, 1.62].map((y, j) => mount(364.4, 1)(u + k * (0.17 + j * 0.02), y, 0.13)),
          0.018,
          strap,
        );
      }
      continue;
    }
    for (const k of [-1, 1]) {
      bar(u + k * 0.24, 0.6, 0.15, u + k * 0.24, 2.82, 0.15, 0.028, steel);
      bar(u + k * 0.24, 0.48, 0.15, u + k * 0.24, 0.6, 0.15, 0.036, black);
      bar(u + k * 0.24, 2.82, 0.15, u + k * 0.24, 2.94, 0.15, 0.036, black);
    }
    slab(u, 1.68, 0.43, 1.92, 0.13, i === 3 ? '#4d5a57' : canvas, 0.09);
    for (const y of [1.06, 1.7, 2.28]) sheet(u, y, 0.5, 0.075, 0.184, strap);
    sheet(u + 0.09, 1.7, 0.07, 0.1, 0.188, brass);
    if (i === 0) sheet(u - 0.05, 1.32, 0.23, 0.31, 0.134, '#4b2f33');
  }
}

function board(g: G) {
  const at = mount(364.6, -1);
  const { sheet, slab, bar } = fitting(g, at);
  slab(0, 1.86, 2.36, 1.36, 0.07, iron);
  sheet(0, 1.86, 2.24, 1.24, 0.074, tagBoard());
  slab(0, 2.66, 2.2, 0.1, 0.17, dark);
  sheet(0, 2.6, 2.02, 0.035, 0.173, cold);
  slab(0, 1.12, 2.2, 0.05, 0.16, steel);
  wire(g, [at(0.9, 2.46, 0.09), at(0.94, 1.9, 0.1), at(0.86, 1.5, 0.13)], 0.009, black);
  bar(0.86, 1.5, 0.13, 0.85, 1.34, 0.13, 0.015, warm, 5);
  // What came off its hooks when the ship went down.
  const r = seed(3641);
  for (let i = 0; i < 17; i++) {
    const z = 364.6 + (r() - 0.5) * 3.4,
      s = section(z)!;
    const x = s.x - s.r + 0.18 + r() * r() * 2.1,
      a = r() * 6.3;
    const p = (u: number, v: number): Point => {
      const e = z + u * Math.sin(a) + v * Math.cos(a);
      return [x + u * Math.cos(a) - v * Math.sin(a), section(e)!.y + 0.017, e];
    };
    g.quad(p(-0.05, -0.08), p(0.05, -0.08), p(0.05, 0.08), p(-0.05, 0.08), tagColour(Math.floor(r() * 3)));
  }
}

const railX = 1.15,
  railY = (z: number) => crown(section(z)!) - 0.34,
  drips = [365.2, 363.5, 362.3, 360.4, 358.8, 357.6, 355.7, 353.9];

function dripRail(g: G) {
  let last: Point | undefined;
  for (let z = 366.4; z >= 352.6; z -= 1.15) {
    const p = over(z, railX, railY(z));
    if (last) g.rod(last, p, 0.028, steel, 6);
    g.rod(p, over(z, railX, crown(section(z)!)), 0.017, iron, 5);
    last = p;
  }
}

function seats(g: G) {
  const at = mount(seatZ, 1);
  const { sheet, slab, bar } = fitting(g, at);
  slab(0, 1.94, 2.7, 0.07, 0.07, brass);
  for (let i = -1; i <= 1; i++) {
    const u = i * 0.86;
    slab(u, 1.32, 0.7, 0.72, 0.09, '#40545f');
    sheet(u, 1.34, 0.56, 0.56, 0.094, '#2c3d47');
    if (i === 1) {
      slab(u, 0.62, 0.7, 0.62, 0.13, '#40545f');
      sheet(u, 0.62, 0.42, 0.05, 0.134, steel);
      continue;
    }
    g.quad(
      at(u - 0.35, 0.52, 0.05),
      at(u + 0.35, 0.52, 0.05),
      at(u + 0.35, 0.5, 0.31),
      at(u - 0.35, 0.5, 0.31),
      '#50666f',
    );
    g.quad(at(u - 0.35, 0.5, 0.31), at(u + 0.35, 0.5, 0.31), at(u + 0.35, 0.44, 0.31), at(u - 0.35, 0.44, 0.31), edge);
    for (const k of [-1, 1]) bar(u + k * 0.31, 0.44, 0.29, u + k * 0.31, 0.12, 0.03, 0.017, steel, 5);
  }
  // One foil blanket, thrown off the first seat and slid to the deck.
  const r = seed(911);
  const cloth = Array.from({ length: 6 }, (_, j) =>
    Array.from({ length: 6 }, (_, i): Point => {
      const f = j / 5;
      const u = -1.24 + i * 0.15 + f * 0.16 * (r() - 0.3);
      const y = [0.94, 0.56, 0.535, 0.3, 0.1, 0.03][j]! + r() * 0.03,
        d = [0.1, 0.13, 0.31, 0.34, 0.33, 0.46][j]! + r() * 0.035;
      return at(u, y, d);
    }),
  );
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 5; i++) {
      const [a, b, c, d] = [cloth[j]![i]!, cloth[j]![i + 1]!, cloth[j + 1]![i + 1]!, cloth[j + 1]![i]!];
      g.tri(a, b, c, foil[(i + j) % 4]!);
      g.tri(a, c, d, foil[(i * 2 + j + 1) % 4]!);
    }
  // Boots set side by side under the seats, and one pair kicked over.
  for (const [u, turn] of [
    [-0.02, 0],
    [0.86, 1],
  ] as const)
    for (const k of [-1, 1]) {
      const x = u + k * 0.09;
      if (turn && k > 0) {
        bar(x + 0.03, 0.06, 0.12, x + 0.3, 0.06, 0.17, 0.055, '#2a2622', 5);
        continue;
      }
      bar(x, 0.03, 0.16, x, 0.27, 0.13, 0.055, '#2a2622', 6);
      bar(x, 0.045, 0.16, x, 0.045, 0.29, 0.043, '#35302a', 5);
      sheet(x, 0.21, 0.07, 0.02, 0.2, '#5c5245');
    }
}

function hoist(g: G) {
  for (const k of [-1, 1]) {
    let last: Point | undefined;
    for (const z of [338.6, 337, 335, 333, 331.6]) {
      const p = over(z, k * 0.62, crown(section(z)!) - 0.09);
      if (last) g.rod(last, p, 0.055, iron, 4);
      last = p;
    }
  }
  const y = section(hoistZ)!.y + crown(section(hoistZ)!) - 0.21;
  g.box(section(hoistZ)!.x, y, hoistZ, 1.5, 0.12, 0.34, plate);
  g.box(section(hoistZ)!.x, y - 0.08, hoistZ, 0.36, 0.13, 0.46, copper);
  for (const k of [-1, 1]) g.box(section(hoistZ)!.x + k * 0.62, y + 0.03, hoistZ, 0.2, 0.18, 0.5, dark);
}

function ward(g: G) {
  mural(g, wardCross(), 332, 1, 2.02, 2.5, 2.5);
  // A dispensary, stripped. One case was left on its lowest shelf.
  const { sheet: s, slab, bar } = fitting(g, mount(lockerZ, -1));
  slab(0, 1.72, 1.8, 2.62, 0.04, dark);
  for (const u of [-0.9, 0, 0.9]) slab(u, 1.72, 0.07, 2.66, 0.23, iron);
  for (const y of [0.46, 1.02, 1.58, 2.14, 2.7, 3.05]) slab(0, y, 1.8, 0.05, 0.22, steel);
  s(0, 3.17, 1.5, 0.12, 0.05, verdigris);
  const r = seed(3314);
  for (let i = 0; i < 13; i++) {
    const row = Math.floor(r() * 4),
      u = (r() - 0.5) * 1.56,
      y = 1.05 + row * 0.56;
    if (Math.abs(u) < 0.08) continue;
    if (r() < 0.36) bar(u - 0.05, y + 0.04, 0.12, u + 0.07, y + 0.04, 0.14, 0.035, '#8a5f3a', 6);
    else bar(u, y, 0.13, u, y + 0.1 + r() * 0.09, 0.13, 0.035, ['#8a5f3a', '#93a39c', '#3f5a63'][i % 3]!, 6);
  }
  slab(0.52, 0.64, 0.56, 0.32, 0.21, '#7d8f88');
  s(0.52, 0.64, 0.08, 0.2, 0.214, '#e4f3e4');
  s(0.52, 0.64, 0.2, 0.08, 0.215, '#e4f3e4');
  s(0.74, 0.74, 0.04, 0.04, 0.216, '#8effb0');
}

function climb(g: G) {
  // Low at first, one side leaning on the wall. Then higher, and the reach gets longer than an arm.
  for (const [i, [z, y, turn]] of (
    [
      [326.3, 1.02, 0.5],
      [325.5, 1.21, 0.34],
      [324.6, 1.12, 0.62],
      [323.7, 1.46, 0.28],
      [322.6, 1.4, 0.2],
      [321.4, 1.83, 0.05],
      [320.3, 2.12, -0.12],
      [319.2, 2.52, -0.2],
    ] as const
  ).entries()) {
    const at = mount(z, -1);
    const w = 0.21,
      h = 0.3;
    const p = (u: number, v: number) =>
      at(u * w * Math.cos(turn) - v * h * Math.sin(turn), y + u * w * Math.sin(turn) + v * h * Math.cos(turn), 0.034);
    g.tile(hand(i), p(-0.5, 0.5), p(0.5, 0.5), p(0.5, -0.5), p(-0.5, -0.5));
  }
}

function count(g: G) {
  const { sheet, bar } = fitting(g, mount(312.9, 1));
  sheet(0, 1.52, 1.32, 0.77, 0.034, tally());
  bar(0.56, 0.42, 0.05, 0.72, 0.4, 0.05, 0.014, steel, 4);
}

/** The rail of a bed's curtain, some of its rings let go. The cloth hangs live, in `triageLife`. */
function rail(g: G) {
  const { slab, bar } = fitting(g, mount(curtainZ, 1));
  bar(-1.62, 2.98, 0.13, 1.62, 2.98, 0.13, 0.026, steel, 6);
  for (const u of [-1.6, 0, 1.6]) bar(u, 2.98, 0.13, u, 3.06, 0, 0.02, iron, 5);
  slab(1.36, 1.5, 0.42, 0.6, 0.05, dark);
  slab(1.36, 1.5, 0.34, 0.5, 0.06, '#c9c3ad');
  for (let i = 0; i < 6; i++) slab(1.34, 1.66 - i * 0.065, 0.22 - (i % 3) * 0.05, 0.012, 0.064, black);
}

/** The curtain of the first bed, drawn halfway and torn down from there on. */
function curtain(g: G, t: number) {
  const at = mount(curtainZ, 1);
  const n = 17;
  const rows = [2.94, 2.2, 1.5, 1.05, 0.42];
  const p = (i: number, j: number): Point => {
    // Past the last whole ring the cloth's own weight pulls its edge down.
    const fallen = Math.max(0, i - 12) * 0.2,
      loose = j / 4;
    const u = -1.56 + i * 0.128 + loose * (0.03 * Math.sin(t * 0.8 + i * 0.35) - fallen * 0.25);
    const d = 0.125 + 0.055 * Math.sin(i * 1.85) + loose * 0.022 * Math.sin(t * 0.8 + i * 0.5);
    return at(u, rows[j]! - fallen * (1 - loose * 0.35), d);
  };
  const cloth = ['#8fa9a2', '#6d8883', '#a3b9b0', '#5f7a77'];
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < 4; j++) {
      // It soaked up from the hem, highest where somebody held on.
      const stained = j > [4, 3, 3, 2, 1, 2, 3][i - 5]!;
      g.quad(
        p(i, j),
        p(i + 1, j),
        p(i + 1, j + 1),
        p(i, j + 1),
        stained ? (i % 2 ? '#6b4340' : '#573534') : cloth[i % 4]!,
      );
    }
  for (let i = 0; i < 13; i += 2) g.rod(p(i, 0), at(-1.56 + i * 0.128, 3, 0.13), 0.009, edge, 4);
}

/** Three films left up, taken of one chest on three days. */
function lightBox(g: G) {
  const at = mount(filmZ, -1);
  const { sheet, slab, bar } = fitting(g, at);
  slab(0, 1.94, 2.62, 1.12, 0.09, iron);
  slab(0, 1.32, 2.62, 0.05, 0.16, steel);
  slab(0, 2.54, 2.62, 0.08, 0.14, dark);
  for (const [i, u] of [-0.83, 0, 0.83].entries()) {
    sheet(u, 1.94, 0.74, 0.96, 0.094, i === 0 ? '#3b5a62' : '#b9e6e2');
    bar(u - 0.1, 2.44, 0.11, u + 0.1, 2.44, 0.11, 0.022, edge, 5);
    // The last was clipped up in a hurry.
    const turn = i === 2 ? 0.07 : 0;
    const p = (x: number, y: number) =>
      at(u + x * Math.cos(turn) - y * Math.sin(turn), 1.93 + x * Math.sin(turn) + y * Math.cos(turn), 0.1);
    g.tile(film(i as 0 | 1 | 2), p(-0.31, 0.41), p(0.31, 0.41), p(0.31, -0.41), p(-0.31, -0.41));
  }
  bar(0.5, 1.37, 0.12, 0.66, 1.37, 0.14, 0.012, '#c8463a', 5);
}

/** Two beds stood on end. They were across the hatch once, and somebody pulled them off it again. */
function beds(g: G) {
  const at = mount(bedZ, 1);
  for (const [u0, turn, d] of [
    [-0.72, 0.03, 0.1],
    [0.42, -0.16, 0.13],
  ] as const) {
    const p = (x: number, y: number, out = 0) =>
      at(u0 + x * Math.cos(turn) - y * Math.sin(turn), 0.06 + x * Math.sin(turn) + y * Math.cos(turn), d + out);
    const w = 0.44,
      h = 2.12;
    for (const x of [-w, w]) g.rod(p(x, 0), p(x, h), 0.034, '#7d8f94', 6);
    for (const y of [0.02, h]) g.rod(p(-w, y), p(w, y), 0.034, '#7d8f94', 6);
    for (let i = 1; i < 8; i++) g.rod(p(-w, (h * i) / 8), p(w, (h * i) / 8 + (i % 3) * 0.02), 0.012, iron, 4);
    for (const x of [-0.2, 0.06, 0.27]) g.rod(p(x, 0.02), p(x + 0.03, h), 0.01, iron, 4);
    for (const x of [-w, w]) g.rod(p(x, 0.18), p(x, 0.18, 0.08), 0.045, black, 7);
  }
  // A mattress still strapped into the first, split along its seam.
  const { slab, sheet, bar } = fitting(g, at);
  slab(-0.74, 1.2, 0.74, 1.5, 0.16, '#6f7a70', 0.09);
  for (const y of [0.8, 1.55]) sheet(-0.74, y, 0.82, 0.07, 0.165, strap);
  sheet(-0.6, 1.22, 0.05, 0.62, 0.164, '#c9bd95');
  bar(-0.3, 1.86, 0.17, 0.3, 1.6, 0.17, 0.02, strap, 4);
  deckMark(g, drag(), 0.45, 305.2, 1, 3.2, 0.16);
}

export const triage: readonly Piece[] = [
  { z: 416, draw: (g) => searchMark(g, 416, 1, 0) },
  { z: curtainZ, draw: rail },
  { z: phoneZ, draw: phone },
  { z: 364.4, draw: litters },
  { z: 364.6, draw: board },
  { z: 360, draw: dripRail },
  { z: seatZ, draw: seats },
  { z: filmZ, draw: lightBox },
  { z: hoistZ, draw: hoist },
  { z: lockerZ, draw: ward },
  { z: 323, draw: climb },
  { z: 312.9, draw: count },
  { z: bedZ, draw: beds },
  { z: 338.5, draw: (g) => deckMark(g, hand(1), 0.9, 338.5, 0.24, 0.34, 1.1) },
];

/** The curtain, the handset on its cord, the films' lamps, the drips, and the hoisted stretcher, still turning on its
 *  chains. */
export const triageLife: Life = (g, t) => {
  const near = (z: number, r: number) => Math.abs(g.cam.z - z) < r;
  markLife(g, 416, 1, 1, t);
  if (near(curtainZ, 15)) curtain(g, t);
  if (near(filmZ, 14)) {
    const at = mount(filmZ, -1);
    // The middle tube is failing slowly. The last burns as steady as the day it was switched on.
    g.glow(...at(0, 1.94, 0.2), 1.25, cold, 0.2 + 0.07 * Math.sin(t * 2.6) * Math.sin(t * 0.9));
    g.glow(...at(0.83, 1.94, 0.2), 1.35, cold, 0.34);
  }
  if (near(phoneZ, 13)) {
    const at = mount(phoneZ, -1);
    const a = 0.13 * Math.sin(t * 1.7),
      b = 0.17 * Math.sin(t * 1.7 - 0.5);
    wire(g, [at(-0.19, 1.56, 0.12), at(-0.24 + a * 0.3, 1.2, 0.15), at(-0.25 + a, 0.8, 0.14)], 0.013, black);
    const x = -0.25 + a;
    g.rod(at(x, 0.8, 0.14), at(x + b * 0.4, 0.55, 0.14), 0.026, dark, 6);
    for (const y of [0.78, 0.56]) g.rod(at(x + (0.8 - y) * b, y, 0.13), at(x + (0.8 - y) * b, y, 0.2), 0.042, edge, 7);
    g.glow(...at(0, 1.86, 0.15), 0.42, cold, 0.24);
  }
  if (near(359.5, 21))
    for (const [i, z] of drips.entries()) {
      const s = section(z)!,
        top = railY(z);
      const sway = 0.045 * Math.sin(t * 1.1 + i * 1.9);
      const p = (u: number, y: number, d = 0): Point => [s.x + railX + u, s.y + y, z + d];
      const spent = i === 2 || i === 5;
      const wide = spent ? 0.055 : 0.085;
      const foot = Math.max(3.44, top - 0.62);
      g.rod(p(0, top), p(sway * 0.4, top - 0.16), 0.008, steel, 4);
      const bag = (y0: number, y1: number, w: number, c: string) =>
        g.box(...p(sway * (0.5 + (top - y1) * 0.6), (y0 + y1) / 2), w * 2, y0 - y1, spent ? 0.02 : 0.05, c);
      bag(top - 0.16, foot + 0.13, wide, spent ? '#55625f' : '#6d8782');
      if (!spent) bag(top - 0.3, foot + 0.12, wide + 0.004, i % 3 ? '#5d958b' : '#7d322f');
      g.rod(p(sway * 0.8, foot + 0.12), p(sway * 1.2 + 0.03, foot - 0.06), 0.007, '#c4d5cf', 3);
    }
  if (near(hoistZ, 17)) {
    const s = section(hoistZ)!,
      top = s.y + crown(s) - 0.33;
    // It hangs by one end lower than the other, and every slow turn brings the cut straps round.
    const turn = 0.2 + 0.075 * Math.sin(t * 0.62),
      swing = 0.07 * Math.sin(t * 0.93);
    const p = (u: number, v: number, h = 0): Point => [
      s.x + swing + u * Math.cos(turn) - v * Math.sin(turn),
      s.y + 3.72 + h + v * 0.13,
      hoistZ + u * Math.sin(turn) + v * Math.cos(turn),
    ];
    for (const u of [-0.27, 0.27]) {
      g.rod(p(u, -1.02), p(u, 1.02), 0.024, steel, 6);
      for (const v of [-0.86, 0.86]) g.rod([s.x + u * 0.5, top, hoistZ + v * 0.16], p(u, v), 0.011, edge, 4);
    }
    g.quad(p(-0.25, -0.88, -0.03), p(0.25, -0.88, -0.03), p(0.25, 0.88, -0.03), p(-0.25, 0.88, -0.03), canvas);
    g.quad(p(-0.17, -0.42, -0.034), p(0.13, -0.42, -0.034), p(0.18, 0.3, -0.034), p(-0.12, 0.38, -0.034), '#512f33');
    for (const [k, v] of [-0.5, 0.02, 0.56].entries()) {
      const long = 0.17 + 0.04 * k;
      for (const u of [-0.27, 0.27])
        g.quad(p(u, v), p(u, v + 0.07), p(u * 1.05, v + 0.07, -long), p(u * 1.05, v + 0.02, -long - 0.02), strap);
    }
    const lamp = over(hoistZ, 0, crown(s) - 0.36);
    g.glow(...lamp, 1.5, cold, 0.26);
    roomLight(g, s.x, s.y + 3.1, hoistZ, cold, 0.62 * Math.max(0, 1 - Math.abs(g.cam.z - hoistZ) / 6), 6);
  }
  if (near(lockerZ, 15)) {
    const blink = 0.5 + 0.5 * Math.sin(t * 2.4);
    g.glow(...mount(lockerZ, -1)(0.74, 0.74, 0.25), 0.34, '#8effb0', 0.2 + 0.34 * blink);
  }
  if (near(319, 13)) g.glow(...along(319.2, -1, 2.55, 0.2), 0.9, warm, 0.07);
};
