// The basin itself: its mesh, the peat apron, the escarpment, rocks, mineral fans and the billboard flora, with the
// stains, rocks and crystals the rest of Raum builds from.
import type { Colour, G, Point } from '../render/g.ts';
import { height, xs, zs } from './ground.ts';
import {
  abs,
  cos,
  flora,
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
import { peat } from './paint.ts';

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
  g: G,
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
      if (abs(u) < 16 && v > -120 && v < -86) break;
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
      if (x >= -24 && u <= 24 && z >= -125 && v <= -85) continue;
      const a = pt(x, z),
        b = pt(u, z),
        c = pt(u, v),
        d = pt(x, v);
      let p = pick(ground),
        q = pick(ground);
      if ((x === 24 || u === -24) && z >= -125 && v <= -85) p = q = '#544a3f';
      g.tri(a, b, d, p);
      g.tri(b, c, d, q);
    }
  g.tile(peat(), [-24, 0.001, -125], [24, 0.001, -125], [24, 0.001, -85], [-24, 0.001, -85]);
  // Escarpment and staggered, tilted cap rock.
  for (let i = 0; i < 61; i++) {
    const a = (tau * i) / 61,
      r = R(128, 166),
      x = sin(a) * r,
      z = -84 - cos(a) * r,
      h = R(12, 39);
    for (let k = 0; k < 3; k++)
      rock(g, x + R(-11, 11), height(x, z) - 8, z + R(-9, 9), R(8, 23), h * R(0.6, 1.03), R(11, 24));
  }
  for (let i = 0; i < 83; i++) {
    const x = R(-95, 95),
      z = R(-181, -25);
    if ((abs(x) < 41 && z > -150) || (x > 0 && x < 54 && z > -133) || abs(z + 130) < 7) continue;
    const h = R(1.7, 9.2);
    rock(g, x, height(x, z) - 2.5, z, h * 0.7, h * 1.3, h * 0.53);
  }
  for (let i = 0; i < 118; i++) {
    const x = R(-44, 42),
      z = R(-146, -81);
    if (abs(z + 130) < 6 || (abs(x) < 17 && z > -121) || (x < -13 && abs(z + 112) < 4) || (x > 3 && z > -121)) continue;
    const r = R(0.36, 1.76);
    rock(g, x, height(x, z), z, r, r * 0.86, r * 0.87, true);
  }
  for (let i = 0; i < 255; i++) {
    const x = R(-23, 23),
      z = R(-123, -86.1),
      r = 0.035 + 0.31 * pow(rand(), 6);
    if (hypot(x, z + 101) < 3.1) continue;
    rock(g, x, height(x, z), z, r, r * 0.47, r * 0.76, true);
  }
  for (const a of [
    [-25, -169, 36.5, 10],
    [40, -169, 23, 8],
    [-53, -114, 29, 7],
    [61, -101, 15, 7],
    [-22, -99, 14, 8],
    [-19.8, -90, 9, 6],
    [21, -107, 11, 9],
    [25, -118, 5, 5],
    [11, -124, 4, 6],
    [-8, -123, 2.65, 5],
    [-17, -106, 5, 4],
  ] as [number, number, number, number][])
    fan(g, ...a);
  // Mixing small ground cover into stands ties roots to the terrain. Group by
  // species to avoid per-blade texture changes.
  const grove: { k: number; x: number; z: number; h: number }[] = [];
  function plant(k: number, x: number, z: number, s: number): void {
    const h = species[k]!.meters * s;
    if (x > -28 && x < -14 && abs(z + 111) < 2 && k % 4 !== 3) return;
    if (x > -2 && x < 41 && z < -110 && z > -121 && k % 4 === 0) return;
    grove.push({ k, x, z, h });
    if (k % 4 < 3 && abs(x) < 24 && z < -86 && z > -125)
      stain(g, x, z, h * 0.36, h * 0.23, k >= 8 ? '#392830' : '#373336');
  }
  for (let i = 0; i < 325; i++) {
    const x = R(-60, 62),
      z = R(-162, -70);
    if (
      abs(z + 130) < 5.4 ||
      (abs(x) < 16.7 && z > -121) ||
      (x > -23 && x < 12 && z > -125 && z < -111) ||
      (x > 7 && x < 50 && z > -120 && z < -108)
    )
      continue;
    const v = sin(x * 0.19 + z * 0.1) + cos(z * 0.24 - x * 0.06);
    const family = abs(x) < 25 && z > -100 ? 8 : v > 0.52 ? 0 : v < -0.48 ? 8 : 4;
    const k = rand() < 0.18 ? 0 : rand() < 0.51 ? 1 : 2;
    plant(k + family, x, z, R(0.6, 1.28));
    if (i % 2 === 0) plant(family + 3, x + 1.6, z - 0.3, R(0.68, 1.3));
  }
  for (let i = 0; i < 110; i++) {
    const x = R(-17, 17),
      z = R(-121, -86);
    if (abs(x) < 2.5 || hypot(x, z + 101) < 3.6) continue;
    plant(abs(x) > 12 && i % 4 === 0 ? 10 : pick([3, 7, 7, 11]), x, z, R(0.4, 1.16));
  }
  for (const [k, x, z, s] of [
    [0, -28, -116, 1.12],
    [4, -29, -118, 1.3],
    [1, -25, -113, 1],
    [1, -23.18, -112, 0.87],
    [2, -24.6, -112.7, 0.77],
    [10, -19.1, -115, 0.81],
    [9, -18.6, -116, 1.1],
    [8, 19, -97, 1.25],
    [0, 17.7, -115, 1.4],
    [8, -13.6, -124, 0.73],
    [0, -17.8, -107, 1.1],
    [1, 6, -91, 1.05],
    [9, -6, -92, 0.86],
    [10, -9, -93, 0.95],
    [10, 4, -90, 0.46],
    [2, -3.3, -90, 0.72],
    [1, 12, -111, 1],
  ] as const)
    plant(k, x, z, s);
  for (const { k, x, z, h } of grove.sort((a, b) => a.k - b.k)) {
    const c = flora[k];
    if (c) g.sprite(c, x, height(x, z) - h * 0.026, z, (h * c.width) / c.height, h);
  }
}
