// The basin itself: its mesh, the peat apron, the escarpment, rocks, mineral fans and the billboard flora, with the
// stains, rocks and crystals the rest of Raum builds from.
import type { Colour, G, Point } from '../render/g.ts';
import { apron, height, roadZ, xs, zs } from './ground.ts';
import { fringe, rooted, shoulder, yardEdges, type Footprints } from './fringes.ts';
import {
  abs,
  cos,
  floor,
  ground,
  hypot,
  lerpPoint,
  min,
  pick,
  pow,
  R,
  rand,
  sin,
  species,
  stone,
  tau,
  vein,
  type V,
} from './kit.ts';

/** A seven-sided stain on the ground about (x, z), `w` by `d`, `y` above it. */
export function stain(g: G, x: number, z: number, w: number, d: number, c: Colour, y = 0.014): void {
  const n = 7;
  function pt(i: number): V {
    const a = (i * tau) / n,
      r = 0.83 + rand() * 0.29,
      s = x + cos(a) * w * r,
      t = z + sin(a) * d * r;
    return [s, height(s, t) + y, t];
  }
  const a = pt(0);
  let b = a;
  for (let i = 1; i <= n; i++) {
    const e = i === n ? a : pt(i);
    g.tri([x, height(x, z) + y, z], b, e, c);
    b = e;
  }
}
/** A rock at (x, y, z): a loose five-sided one, or a seven-sided one with banded strata. */
export function rock(g: G, x: number, y: number, z: number, r: number, h: number, d: number, loose = false): void {
  const n = loose ? 5 : 7,
    dx = r * R(-0.35, 0.35),
    dz = d * R(-0.33, 0.33),
    fall = R(-0.18, 0.18),
    a = rand() * tau;
  const root = Array.from({ length: n }, (_, i): [number, number] => {
    const q = a + (i * tau) / n;
    return [sin(q) * R(0.67, 1.24), cos(q) * R(0.65, 1.19)];
  });
  const lip = root.map(([u, v]): V => [
    x + u * r * 0.57 + dx * 0.8,
    y + h * (0.73 + u * fall + R(-0.18, 0.18)),
    z + v * d * 0.51 + dz * 0.89,
  ]);
  const foot = root.map(([u, v]): V => [x + u * r, y - min(3, h * 0.18) - 0.13, z + v * d]);
  const center: V = [x + dx, y + h, z + dz];
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    if (loose) {
      g.quad(foot[i]!, foot[k]!, lip[k]!, lip[i]!, pick(stone));
    } else {
      const b = 0.11 + (i % 3) * 0.12,
        a = lerpPoint(foot[i]!, lip[i]!, b),
        e = lerpPoint(foot[k]!, lip[k]!, b);
      g.quad(foot[i]!, foot[k]!, e, a, pick(stone));
      g.quad(a, e, lip[k]!, lip[i]!, pick(stone));
      g.quad(a, e, lerpPoint(foot[k]!, lip[k]!, b + 0.055), lerpPoint(foot[i]!, lip[i]!, b + 0.055), '#352f32');
    }
    g.tri(lip[i]!, lip[k]!, center, pick(ground));
  }
}
/** A five-sided mineral spike from (x, y, z), `h` tall, leaning by (dx, dz); `detail` adds glowing seams. */
export function crystal(
  g: Pick<G, 'quad' | 'tri' | 'rod'> | undefined,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  dx: number,
  dz: number,
  detail: boolean,
): void {
  const n = 5,
    a = rand() * tau;
  const foot: Point[] = [],
    mid: Point[] = [],
    edge: Point[] = [];
  for (let i = 0; i < n; i++) {
    const b = a + (i * tau) / n,
      u = cos(b) * r,
      v = sin(b) * r;
    const f = 0.27 + R(-0.06, 0.14);
    foot.push([x + 0.69 * u, y - 0.35, z + 0.69 * v]);
    mid.push([x + dx * f + u, y + h * f, z + dz * f + v]);
    edge.push([x + dx * 0.78 + u * 0.73, y + h * R(0.68, 0.89), z + dz * 0.78 + v * 0.73]);
  }
  // A clearance can omit the whole spike. Still consume its shape's random stream so later spikes stay put.
  if (!g) return;
  const tip: V = [x + dx, y + h, z + dz];
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n,
      a = (i * 3 + floor(x)) & 3;
    g.quad(foot[i]!, foot[k]!, mid[k]!, mid[i]!, vein[a % 2]!);
    g.tri(mid[i]!, mid[k]!, edge[k]!, vein[1 + a]!);
    g.tri(mid[i]!, edge[k]!, edge[i]!, vein[2 + a]!);
    g.tri(edge[i]!, edge[k]!, tip, vein[2 + ((a + 2) % 5)]!);
    if (detail && a === 2) {
      g.rod(lerpPoint(mid[i]!, edge[i]!, 0.25), edge[i]!, r * 0.027, '#fd5141', 3);
      g.rod(edge[i]!, tip, r * 0.014, '#ffb484', 3);
    }
  }
}
/** A fan of `n` crystals about (x, z), `h` across, with veins running out over the ground. */
export function fan(g: G, x: number, z: number, h: number, n: number): void {
  const y = height(x, z);
  for (let i = 0; i < n; i++) {
    const a = rand() * tau,
      w = h * R(0.1, 0.24),
      r = R(0.44, 1.08) * h * (i === 0 ? 1.04 : 0.71);
    const u = cos(a) * w,
      v = sin(a) * w;
    crystal(g, x + u, height(x + u, z + v) - 0.2, z + v, r, R(0.07, 0.15) * r, u * 1.57, v * 1.33, i < 4);
  }
  for (let i = 0; i < 4; i++) {
    let a = rand() * tau,
      p: V = [x, y + 0.15, z];
    for (let j = 1; j < 5; j++) {
      a += R(-0.23, 0.23);
      const u = x + cos(a) * h * j * 0.16,
        v = z + sin(a) * h * j * 0.16;
      const b: V = [u, height(u, v) + 0.04, v];
      if (apron(u, v, 1)) break;
      g.rod(p, b, h * 0.007 * (5 - j), pick(vein.slice(0, 3)), 4);
      p = b;
    }
  }
}
/** The basin: its mesh, the apron's peat, the escarpment and rocks, the mineral fans and the plants. */
export function terrain(g: G): void {
  const pt = (x: number, z: number): V => [x, height(x, z), z];
  for (let j = 1; j < zs.length; j++)
    for (let i = 1; i < xs.length; i++) {
      const x = xs[i - 1]!,
        z = zs[j - 1]!,
        u = xs[i]!,
        v = zs[j]!;
      if (apron(x, z) && apron(u, v)) continue;
      const a = pt(x, z),
        b = pt(u, z),
        c = pt(u, v),
        d = pt(x, v);
      let p = pick(ground),
        q = pick(ground);
      if (apron(x, z, 3)) p = q = '#554a3d';
      if (abs(x) > 158 || z < -242 || z > 85) {
        const steppe = sin((x + 0.35 * z) * 0.031) + cos((z - 0.51 * x) * 0.026);
        p = steppe < -0.7 ? '#324244' : steppe > 0.9 ? '#765b43' : '#4d4d42';
        q = steppe < -0.7 ? '#394a49' : steppe > 0.9 ? '#665447' : '#505549';
      }
      g.tri(a, b, d, p);
      g.tri(b, c, d, q);
    }
  // Separate ridges leave long open sight lines instead of enclosing the wreck.
  for (let i = 0; i < 86; i++) {
    const a = (tau * i) / 86;
    const r = R(240, 356) + 56 * sin(a * 4.2),
      x = sin(a) * r,
      z = -110 - cos(a) * r;
    if (abs(z - roadZ) < 32) continue;
    const h = R(21, 73);
    for (let j = 0; j < 2; j++)
      rock(g, x + R(-18, 18), height(x, z) - 17, z + R(-12, 12), R(10, 30), h * R(0.72, 1.04), R(17, 36));
  }
  for (let i = 0; i < 83; i++) {
    const x = R(-95, 95),
      z = R(-181, -25);
    if (apron(x, z, 9) || abs(z - roadZ) < 9 || abs(z + 182) < 19 || (x > 0 && x < 61 && z < -47)) continue;
    const h = R(1.7, 9.2);
    rock(g, x, height(x, z) - 2.5, z, h * 0.7, h * 1.3, h * 0.53);
  }
  for (let i = 0; i < 118; i++) {
    const x = (i % 2 ? 1 : -1) * R(51, 78),
      z = R(-146, -81);
    if (abs(z - roadZ) < 8 || (x > 0 && z > -120)) continue;
    const r = R(0.36, 1.76);
    rock(g, x, height(x, z), z, r, r * 0.86, r * 0.87, true);
  }
  for (const a of [
    [-64, -223, 36.5, 10],
    [81, -235, 23, 8],
    [-71, -111, 29, 7],
    [86, -87, 15, 7],
    [-55, -96, 14, 8],
    [-53, -86, 9, 6],
    [57, -116, 11, 9],
    [64, -128, 5, 5],
    [19, -147, 4, 6],
    [-15, -146, 2.65, 5],
    [-51, -101, 5, 4],
  ] as [number, number, number, number][])
    fan(g, ...a);
  // Mixing small ground cover into stands ties roots to the terrain. Group by
  // species to avoid per-blade texture changes.
  const grove: { k: number; x: number; z: number; h: number }[] = [];
  function stand(k: number, x: number, z: number, s: number): void {
    const h = species[k]!.meters * s;
    grove.push({ k, x, z, h });
  }
  for (let i = 0; i < 325; i++) {
    const x = R(-116, 126),
      z = R(-243, -69);
    if ((abs(x) < 17 && z > -121) || abs(z + 181) < 10) continue;
    const v = sin(x * 0.19 + z * 0.1) + cos(z * 0.24 - x * 0.06);
    const family = abs(x) < 25 && z > -100 ? 8 : v > 0.52 ? 0 : v < -0.48 ? 8 : 4;
    const k = rand() < 0.18 ? 0 : rand() < 0.51 ? 1 : 2;
    stand(k + family, x, z, R(0.6, 1.28));
    if (i % 2 === 0) {
      const a = x * 0.68 + z * 0.13,
        reach = 1.22 + sin(z) * 0.47;
      stand(family + 3, x + reach * sin(a), z + reach * cos(a), R(0.68, 1.3));
    }
  }
  for (let i = 0; i < 138; i++) {
    // Mineral fans infect nearby growth. A stand can carry all three sizes of understory.
    const flank = (i % 2 ? 1 : -1) * R(49.3, 59),
      z = R(-144, -86);
    const nearFan = flank < 0 ? abs(z + 94) < 11 : abs(z + 116) < 8;
    const row = nearFan ? 8 : sin(z * 0.33 + flank * 0.1) > 0 ? 0 : 4;
    stand(row + (i % 11 === 0 ? 0 : 1 + (i % 3)), flank, z, R(0.48, 1.26));
  }
  for (const { k, x, z, h } of grove.sort((a, b) => a.k - b.k)) {
    if (!rooted(g, k, x, z, h, shoulder)) continue;
    // Broken ground under arches and sedges near the walk. Leave the distant silhouettes alone.
    if (abs(x) < 73 && z > -171 && (k % 4 === 0 || k % 4 === 3)) {
      const angle = x - z * 0.71,
        spread = k % 4 ? 0.54 : 1.34;
      fringe(g, x + spread * cos(angle), z + spread * sin(angle), k - (k % 4), shoulder, 0.94 + 0.23 * cos(x + z));
    }
  }
}

/** Small pebbles settle into new impact hollows; they never float over the cuts. */
export function grit(g: G, depth: (x: number, z: number) => number, panels: Footprints = []) {
  for (let i = 0; i < 255; i++) {
    const x = R(-44, 44),
      z = R(-141, -89),
      r = 0.035 + 0.31 * pow(rand(), 6);
    if (hypot(x, z + 101) < 3.1) continue;
    rock(g, x, -depth(x, z), z, r, r * 0.47, r * 0.76, true);
  }
  yardEdges(g, depth, panels);
}
