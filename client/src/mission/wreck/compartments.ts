// Free-standing objects in the expanded deck sections. The room supplies their
// collision footprints, including the instant the cargo hoist tears loose.
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import { section } from '../passages.ts';
import { endplate, monitor } from './cabinet.ts';
import { spike } from './crystal.ts';
import { black, cold, copper, dark, edge, iron, seed, steel, warm, wire } from './kit.ts';
import { abyss, bone, brass, plate } from './insignia.ts';
import { skin, tiles } from './skins.ts';
import { stamp } from './stamps.ts';

type Solid = Run['walls'][number];
const alarm = '#f96048';
const theatre = '#85d2c0';

// Dithered safety glass retains transparent pixels in the opaque texture pass.
// Condensation collects at the foot and along the glazing bars.
function glass() {
  const key = 'dr-laminate';
  const saved = tiles.get(key);
  if (saved) return saved;
  const sheet = new OffscreenCanvas(96, 128);
  const ctx = sheet.getContext('2d')!,
    rand = seed(4931);
  for (let x = 0; x < 96; x++) {
    const drip = rand() < 0.05 ? rand() * 48 : 0;
    for (let y = 0; y < 128; y++) {
      const frost = Math.max(0, (y - 109) / 19, (8 - x) / 8, (x - 87) / 9);
      if ((x + y * 3) % 16 === 1 || rand() < frost * 0.59 || y < drip) {
        ctx.fillStyle = (x + y * 0.44) % 64 < 9 ? '#60818a' : rand() > 0.5 ? '#476979' : '#365767';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  tiles.set(key, sheet);
  return sheet;
}

function ward(g: G, { x, z, d, w }: Solid, y: number) {
  // A pair of surgical tables on a common rail. One has rolled onto its side.
  for (const s of [-1, 1]) {
    const a = z + s * 1.64;
    g.box(x, y + 2.04, z + s * (d / 2 - 0.09), w, 4.06, 0.18, plate);
    endplate(g, x, y, z + (s * d) / 2, w, s, true);
    g.box(x, y + 3.99, a, 1.63, 0.24, 3.26, iron);
    for (const k of [-1, 1]) {
      g.box(x + k * 0.73, y + 2.11, a - s * 1.5, 0.1, 4.2, 0.1, steel);
      g.box(x + k * 0.63, y + 3.83, a, 0.088, 0.07, 2.56, theatre);
      g.box(x + k * 0.77, y + 1.04, a, 0.05, 0.07, 2.74, steel);
    }
    if (s > 0) {
      g.box(x, y + 0.86, a, 1.26, 0.19, 2.44, steel);
      g.box(x, y + 1, a, 1.19, 0.12, 2.35, '#758989');
      g.box(x, y + 1.11, a - 0.85, 0.84, 0.15, 0.36, bone);
      for (const v of [-1, 1]) {
        g.box(x, y + 0.15, a + v * 0.89, 1, 0.16, 0.18, iron);
        g.rod([x, y + 0.13, a + v * 0.89], [x, y + 0.79, a - v * 0.48], 0.071, edge, 5);
        for (const i of [-1, 1]) g.box(x + i * 0.49, y + 0.11, a + v * 0.89, 0.09, 0.21, 0.22, black);
      }
      g.tile(
        stamp(1),
        [x - 0.45, y + 1.066, a - 0.48],
        [x + 0.53, y + 1.066, a - 0.48],
        [x + 0.53, y + 1.066, a + 0.66],
        [x - 0.45, y + 1.066, a + 0.66],
      );
    } else {
      g.box(x - 0.14, y + 0.7, a, 0.21, 1.26, 2.35, steel, 0, -0.11, 0.19);
      for (const k of [-1, 1]) g.box(x + 0.26, y + 0.49, a + k * 0.76, 1.02, 0.1, 0.24, iron, 0, 0, -0.3);
      g.box(x - 0.27, y + 0.11, a, 0.82, 0.16, 1.18, '#4b6166');
    }
    // Jointed theatre lamp and an EKG whose final trace has gone flat.
    g.rod([x, y + 3.91, a], [x + 0.43, y + 3.32, a + 0.43], 0.065, edge);
    g.rod([x + 0.43, y + 3.32, a + 0.43], [x, y + 2.71, a - 0.23], 0.055, iron);
    g.rod([x, y + 2.71, a - 0.23], [x, y + 2.55, a - 0.23], 0.41, steel, 8);
    g.rod([x, y + 2.55, a - 0.23], [x, y + 2.52, a - 0.23], 0.32, cold, 8);
    g.box(x + 0.55, y + 1.89, a - 0.96, 0.25, 0.58, 0.82, dark);
    g.box(x + 0.684, y + 1.89, a - 0.96, 0.025, 0.44, 0.72, black);
    monitor(g, x + 0.701, y + 1.89, a - 0.96, s > 0);
    wire(
      g,
      [
        [x + 0.52, y + 1.92, a - 0.96],
        [x + 0.53, y + 1.43, a - 0.44],
        [x + 0.61, y + 1.28, a + 0.11],
        [x + 0.61, y + 1.06, a + 0.38],
      ],
      0.018,
      black,
    );
  }
}

function isolation(g: G, { x, z, d, w }: Solid, y: number) {
  const r = seed(860);
  for (const s of [-1, 1]) {
    const side = x + s * w * 0.49;
    endplate(g, x, y, z + (s * d) / 2, w, s, false);
    g.box(x, y + 2.12, z + s * (d / 2 - 0.08), w, 4.26, 0.16, plate);
    for (let j = -1; j <= 1; j++) {
      const a = z + j * 2.12;
      // The infected cell has burst out above the toe rail.
      if (j !== -1)
        g.tile(
          glass(),
          [side, y + 3.62, a - 1.06],
          [side, y + 3.62, a + 1.06],
          [side, y + 0.58, a + 1.06],
          [side, y + 0.58, a - 1.06],
        );
      if (j === -1)
        for (let shard = 0; shard < 9; shard++) {
          const v = a - 0.99 + shard * 0.22;
          const h = 0.17 + (0.36 * Math.abs(shard - 4)) / 4;
          g.tri(
            [side, y + 0.8, v],
            [side + s * 0.11, y + 0.8 + h, v + 0.066],
            [side, y + 0.8, v + 0.225],
            shard % 3 ? steel : edge,
          );
        }
      for (const k of [-1, 1]) {
        g.box(side, y + 2.1, a + k * 1.01, 0.104, 3.25, 0.11, iron);
        g.box(side - s * 0.09, y + 2.12, a + k * 0.87, 0.07, 2.93, 0.043, j === -1 ? alarm : cold);
      }
      g.box(side, y + 0.76, a, 0.095, 0.12, 2, brass);
      g.box(side, y + 3.47, a, 0.105, 0.11, 2, black);
      g.box(side, y + 3.47, a, 0.114, 0.053, 1.7, j === -1 ? alarm : theatre);
    }
    g.box(x, y + (s < 0 ? 0.31 : 3.99), z, w, 0.62, d, iron);
    for (let i = -2; i < 3; i++) g.box(x, y + (s < 0 ? 0.19 : 4.08), z + i * 1.16, w + 0.04, 0.17, 0.58, dark);
  }
  for (let i = 0; i < 17; i++)
    spike(
      g,
      x + r() - 0.5,
      y + 0.61,
      z - 2.12 + r() - 0.5,
      0.41 + r() * 2.09,
      0.095 + r() * 0.31,
      r() - 0.5,
      r() - 0.5,
      r,
    );
  for (let i = 0; i < 5; i++) {
    const v = z - 3.14 + r() * 0.68;
    wire(
      g,
      [
        [x, y + 0.8, v],
        [x + 0.49, y + 1.41, v],
        [x + 0.51, y + 2.6, v + 0.34],
        [x, y + 3.69, v + 0.24],
      ],
      0.06,
      '#682937',
    );
  }
}

function rack(g: G, { x, z, d, w }: Solid, y: number) {
  const r = seed(534);
  g.box(x, y + 0.026, z, w, 0.14, d, abyss);
  for (const s of [-1, 1]) {
    const u = x + s * (w / 2 - 0.12);
    g.box(u, y + 2.34, z, 0.19, 3.7, d - 0.2, plate, 0, 0.04);
    for (let j = -2; j <= 2; j++) {
      const v = z + j * 1.16;
      g.box(u, y + 2.36, v, 0.25, 3.68, 0.12, copper);
      g.tile(
        skin('wall', Math.floor(r() * 4)),
        [u + s * 0.107, y + 3.64, v - 0.54],
        [u + s * 0.107, y + 3.64, v + 0.54],
        [u + s * 0.107, y + 0.58, v + 0.54],
        [u + s * 0.107, y + 0.58, v - 0.54],
      );
      g.box(u, y + 0.86, v, 0.3, 0.12, 0.52, j === -1 ? alarm : brass);
    }
    g.box(x, y + 2.31, z + s * (d / 2 - 0.13), w - 0.22, 3.75, 0.23, iron);
    for (let j = 0; j < 9; j++)
      g.box(x, y + 0.73 + j * 0.33, z + s * (d / 2 - 0.04), w - 0.46, 0.15, 0.14, j % 4 ? dark : copper);
    for (let j = 0; j < 7; j++)
      spike(g, u, y + 0.18, z - 2.74 + j * 0.88, 0.66 + r() * 1.84, 0.14 + r() * 0.26, -s * r() * 0.42, r() * 0.3, r);
  }
}

export function compartments(g: G, run: Run, steady: boolean) {
  const elapsed = run.t - (run.fallAt ?? -1);
  // Before release there is no room solid. Show the same suspended stack,
  // high above the route, until the room sends the falling wall.
  if (
    run.step === 'survivors' &&
    (run.fallAt ?? -1) < 0 &&
    Math.abs(g.cam.z - 9) <= 26 &&
    !run.walls.some((w) => w.z === 9)
  ) {
    g.cache('dr-crane', () =>
      rack(g, { x: -11.65, z: 9, w: 3, d: 6.4, kind: 'hull', high: 7.42, broken: -1 }, section(9)!.y + 3.91),
    );
  }
  for (const solid of run.walls) {
    const { x, z } = solid;
    if (Math.abs(z - g.cam.z) > 26) continue;
    const v = section(z);
    if (!v) continue;
    if (z === 384) {
      g.cache('dr-surgery', () => ward(g, solid, v.y));
      const dim = steady ? 1 : 1 - 0.76 * Math.pow(Math.max(0, Math.sin(run.t * 2.47)), 32);
      g.light(x + 0.66, v.y + 2.46, z + 1.46, cold, 0.66 * dim, 5.9);
      const sweep = steady ? 0.76 : (run.t * 0.55) % 1;
      g.box(x + 0.705, v.y + 1.86, z + 1.02 - sweep * 0.335, 0.006, 0.028, 0.024, theatre);
      g.glow(x, v.y + 2.51, z + 1.41, 1.47, cold, 0.22 * dim);
    } else if (z === 143) {
      g.cache('dr-specimens', () => isolation(g, solid, v.y));
      g.light(x + 1.22, v.y + 1.65, z + 1.6, cold, 0.73, 5.4);
      g.glow(x + 1, v.y + 2.22, z - 2, 1.74, alarm, 0.31);
    } else if (z === 9) {
      if (!steady && elapsed < 0.74) rack(g, solid, v.y + 3.91 * (1 - (elapsed / 0.74) ** 2));
      else g.cache('dr-rack', () => rack(g, solid, v.y));
      if (!steady && elapsed > 0.74 && elapsed < 1.74) {
        const age = elapsed - 0.74,
          r = seed(8562);
        for (let i = 0; i < 24; i++) {
          const a = x + (r() - 0.5) * (2 + age * 7),
            b = z + 3 + r() * age * 3;
          const h = v.y + Math.max(0.02, (r() * 6 - 6 * age) * age);
          g.box(a, h, b, 0.037, 0.074, 0.11, i % 3 ? iron : warm, age * i, age + i);
        }
      }
    }
  }
}
