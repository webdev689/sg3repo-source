// The beached frigate's hull: sagging sections, plating, the bow plate and its machinery, the insignia, the rupture
// the rail passes through, the bridge, the dorsal sails, and the mineral growth and banks along its flank.
import type { Colour, G, Point } from '../render/g.ts';
import { DeepReach } from '../wreck/wreck.ts';
import { height } from './ground.ts';
import { crystal, fan, rock } from './terrain.ts';
import { abs, ground, iron, lerpPoint, pick, R, rand, sin, type V } from './kit.ts';
import type { Skin } from './paint.ts';

/** The frigate's hull, plated and broken, from the bow at z -86 aft. */
export function beached(g: G, skin: Skin): void {
  const F = DeepReach.colors,
    deep = F.abyss,
    crust = F.plate,
    teal = F.verdigris,
    brass = F.brass;
  const ink = '#0f171d',
    soot = '#282e35',
    black = '#080c11',
    blue = '#3e5964',
    lip = '#445968';
  const plateSet = [0, 1, 2, 3].map(skin);
  // Sag is measured along Z. The bow ploughed into softer ground, the
  // aft plating landed on two older mesas and peeled free of the keel.
  const h = (z: number): number => 13 + 0.122 * (z + 86) + sin(z * 0.12) * 0.54;
  function contour(z: number, w = 1, offset = 0): V[] {
    const y = h(z),
      k = 0.044 * (z + 86),
      lean = 0.057;
    const p = (x: number, v: number): V => [x * w + k, v + lean * x + offset, z];
    return [
      p(-10, -5),
      p(-14, 0.13),
      p(-14, y - 5.1),
      p(-9.2, y - 0.5),
      p(0, y),
      p(9.2, y - 0.5),
      p(14, y - 5.1),
      p(14, 0.13),
      p(10, -5),
    ];
  }
  const palette = [ink, deep, crust, lip, blue, crust, deep, ink];
  function frame(z: number, b: number, w1: number, w2: number, c?: Colour): void {
    const a = contour(z, w1),
      e = contour(z + b, w2);
    for (let i = 0; i < 8; i++) g.quad(a[i]!, e[i]!, e[i + 1]!, a[i + 1]!, c || palette[i]!);
  }
  for (let i = 0; i < 12; i++) {
    const z = -86 + 9 * i,
      u = z + 9;
    // Gash centered on the starboard flank. Mats of cabling hang from
    // sheared transverse beams, never sealing the camera's sightline.
    const broken = i === 4;
    const a = contour(z),
      b = contour(u);
    for (let j = 0; j < 8; j++) {
      if (broken && (j === 6 || j === 5)) continue;
      g.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!, palette[j]!);
      if (j === 6 || j === 1) {
        const d = j === 1 ? -0.12 : 0.12,
          k = (p: Point, q: Point, t: number): V => {
            const v = lerpPoint(p, q, t);
            v[0] += d;
            return v;
          };
        const A = k(a[j]!, a[j + 1]!, 0.02),
          B = k(b[j]!, b[j + 1]!, 0.02),
          C = k(b[j]!, b[j + 1]!, 0.99),
          D = k(a[j]!, a[j + 1]!, 0.99);
        g.tile(plateSet[i === 7 || i === 2 ? 2 : i % 3 === 0 ? 1 : 0]!, A, B, C, D);
      }
    }
    const f = i % 3 === 0;
    frame(z, 0.22, 1, 1.047, soot);
    frame(z + 0.22, 0.64, 1.047, 1.047, f ? blue : soot);
    frame(z + 0.86, 0.14, 1.047, 1, ink);
    for (const s of [-1, 1]) {
      const y = h(z),
        x = (z + 86) * 0.044;
      if (broken && s === 1) continue;
      const side = (w: number, yy: number, t: number): V => [
        x + s * w + 0.044 * t,
        y + yy + t * 0.122 + s * 0.69,
        z + t,
      ];
      g.quad(
        side(13.8, -4.81, 1),
        side(13.8, -4.81, 8.92),
        side(12.9, -3.86, 8.92),
        side(12.9, -3.86, 1),
        f ? teal : blue,
      );
      g.quad(
        side(12.62, -3.6, 1),
        side(12.62, -3.6, 8.91),
        side(12.5, -3.48, 8.91),
        side(12.5, -3.48, 1),
        f ? brass : ink,
      );
      g.rod(side(14.11, -5.53, 1), side(14.11, -5.53, 8.95), 0.24, ink, 5);
      for (let j = 0; j < 6; j++)
        g.rod(
          side(14.35, -5.53, 1.54 + j * 1.2),
          side(14.35, -5.53, 2.04 + j * 1.2),
          0.103,
          rand() < 0.074 ? '#a5c6b2' : blue,
          4,
        );
      g.rod(side(11.9, -2.59, 1.2), side(11.9, -2.59, 8.7), 0.19, soot, 5);
      g.rod(side(12.22, -2.91, 1.2), side(12.22, -2.91, 8.7), 0.13, brass, 4);
      g.box(x + s * 14.8, y - 7.1 + s * 0.66, z + 0.45, 0.32, 4.1, 0.42, blue, 0, 0, -s * 0.13);
      if (f) {
        g.rod(side(14.3, -7.4, 0.4), side(14.3, -8.8, 0.4), 0.32, brass, 4);
      }
      g.box(x + 6.5 * s, y + 0.24, z + 4.81, 3.9, 0.63, 7.7, f ? soot : lip, 0, -0.12, 0.045);
      if (f || i === 7)
        for (let j = 0; j < 5; j++)
          g.box(x + 6.6 * s, y + 0.93, z + 3 + j * 0.85, 3.2, 0.17, 0.44, ink, 0, -0.3, 0.048);
    }
  }
  // Bow plate, layered machinery and the transmat approach.
  const a = contour(-86);
  for (let i = 0; i < 8; i++) g.tri(a[i]!, a[i + 1]!, [0, 5, -86], i % 2 ? crust : deep);
  g.tri(a[8]!, a[0]!, [0, 5, -86], deep);
  for (const s of [-1, 1]) {
    g.box(s * 8.3, 4.1, -86.29, 8.8, 8.1, 0.91, ink);
    for (let j = 0; j < 3; j++) {
      const x = s * (5.38 + 2.92 * j);
      g.box(x, 4, -86.88, 2.53, 7.65, 0.44, j === 1 ? crust : soot);
      for (let r = 1; r < 13; r++) g.box(x, r * 0.52, -87.21, 2.25, 0.21, 0.34, j === 1 ? blue : deep, 0, -0.28);
      g.box(x, 7.54, -87.17, 2, 0.19, 0.14, j === 2 ? brass : teal);
    }
    g.rod([s * 3.5, 6.5, -86.95], [s * 3.5, 0.02, -86.95], 0.39, lip, 5);
    g.rod([s * 3.5, 6.5, -86.95], [s * 1.5, 8.5, -86.95], 0.39, lip, 5);
    g.box(s * 2.96, 2.15, -86.27, 0.8, 4.3, 0.55, soot);
    g.box(s * 2.62, 2.2, -86.72, 0.13, 4, 0.22, teal);
    g.box(s * 2.69, 3.4, -87, 0.29, 0.49, 0.3, '#e58a46');
  }
  g.box(0, 2.2, -86.09, 5.15, 4.5, 0.16, black);
  g.box(0, 4.61, -86.77, 6.84, 0.47, 0.92, lip);
  g.box(0, 6.8, -86.21, 4.6, 3.6, 0.39, deep);
  DeepReach.mark((x, y, u, v, r, c) =>
    g.rod([x * 1.55, 6.68 + y * 1.55, -86.57], [u * 1.55, 6.68 + v * 1.55, -86.57], r * 0.79, c, 5),
  );
  const emblem = (z: number, y: number, r: number): void => {
    const p = (u: number, v: number): V => [14.54 + 0.044 * (z + 86 + u * r), y + v * r, z + u * r];
    g.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), deep);
    DeepReach.mark((x, v, u, w, d, c) => {
      const a = p(x, v),
        b = p(u, w);
      a[0] += 0.12;
      b[0] += 0.12;
      g.rod(a, b, (r * d) / 2, c, 6);
    });
  };
  emblem(-54, 6.5, 3.78);
  emblem(-19, 9.1, 4.08);
  // Rupture. The rail passes through this actual discontinuity.
  g.box(6, 7.8, -45.5, 0.4, 16, 11, black);
  g.box(10, 2.93, -45.5, 12, 0.7, 11, soot);
  g.box(10, 13.9, -45.5, 12, 0.95, 11, soot);
  for (const s of [-1, 1]) {
    const z = -45.5 + 4.4 * s;
    g.box(11, 8, z, 11, 15, 0.33, ink);
    for (let j = 0; j < 7; j++) {
      const v = 14 - j * 1.66,
        p: V = [15.7, v, z];
      g.tri(
        p,
        [16, v + 1.8, z],
        [R(16.5, 19), v + R(-1, 1), z - s * (v > 10 || v < 4 ? R(1, 4) : R(0.25, 1.1))],
        pick(iron),
      );
      if (j % 2) g.rod([7, v, z - 0.35 * s], p, 0.15, pick([brass, crust, lip]), 5);
    }
  }
  for (let j = 0; j < 11; j++) {
    const x = R(9, 15.4),
      z = R(-49.5, -42.5),
      end = abs(z + 47) < 1.9 ? 11.7 : R(4.2, 10.1);
    g.rod([x, 14, z], [x + 0.43, end + 1, z + 0.13], rand() * 0.07 + 0.035, ink, 4);
    g.rod([x + 0.43, end + 1, z + 0.13], [x - 0.19, end, z + 0.16], 0.05, brass, 4);
  }
  g.box(8, 5.3, -44.3, 0.35, 0.18, 2.4, '#c84b34');
  for (let i = 0; i < 8; i++)
    crystal(g, R(12, 17), 3.1, R(-44.5, -42.3), R(1, 6), R(0.22, 0.73), R(0.1, 2), R(-0.5, 0.84), true);
  // A raised bridge and folded dorsal sails, their ends snapped by impact.
  const tower = (x: number, y: number, z: number, w: number, h: number, d: number, c: Colour): void => {
    const a: V[] = [
      [x - w, y, z - d],
      [x + w, y, z - d],
      [x + w, y, z + d],
      [x - w, y, z + d],
    ];
    const b = a.map(([u, v, t]): V => [x + (u - x) * 0.67, v + h, z + (t - z) * 0.57 + h * 0.34]);
    for (let j = 0; j < 4; j++) g.quad(a[j]!, a[(j + 1) % 4]!, b[(j + 1) % 4]!, b[j]!, j % 2 ? c : deep);
    g.quad(...(b as [V, V, V, V]), lip);
  };
  tower(3, 18, -9, 8.3, 9, 13.5, crust);
  g.box(3.1, 27.1, -7, 13.2, 1.5, 19.3, soot);
  g.box(3.1, 28.2, -7, 12.6, 0.84, 19.2, ink);
  g.box(3.1, 29, -7, 13.1, 0.98, 19.3, lip);
  for (let j = 0; j < 16; j++) g.box(9.53, 28.32, -15.7 + j * 1.12, 0.45, 0.43, 0.65, j === 5 ? teal : crust);
  tower(3, 29, -4, 2.9, 8.7, 6.1, crust);
  for (let i = 0; i < 5; i++)
    g.rod([3 + i * 0.53, 36, -3 + i * 1.3], [2 + i * 0.45, 38 + R(2, 7), R(1, 5)], 0.078, ink, 5);
  for (const i of [-1, 1]) {
    const x = 12 * i,
      z = 7;
    g.rod([x * 0.87, 15, z], [x * 2.2, 28, z + 4], 1.23, ink, 5);
    g.rod([x * 0.87, 15, z - 2], [x * 2.2, 28, z + 2], 0.55, brass, 5);
    g.quad([x * 0.86, 18, z - 4], [x * 2.4, 32, z - 2], [x * 2.1, 31, z + 8], [x * 0.79, 17, z + 13], crust);
  }
  // Mineral stalks erupt between armor collars, never presented as intact
  // vessel machinery. Dry masonry radiates from the impact trench.
  for (const [z, x, s] of [
    [-72, 11, 7],
    [-54, 7, 11],
    [-34, -2, 10],
    [-5, 7, 12],
  ] as const) {
    for (let i = 0; i < 8; i++)
      crystal(g, x + R(-3, 2), h(z) - 2, z + R(-5, 5), R(0.46, 1.4) * s, R(0.35, 1.39), R(-3, 6), R(-4, 4), i < 3);
  }
  for (const [x, z, h] of [
    [19, -65, 9],
    [21, -29, 14],
    [-18, -76, 12],
    [17, -78, 4],
    [24, -12, 13],
  ] as const)
    fan(g, x, z, h, 6);
  for (let i = 0; i < 46; i++) {
    const x = R(14, 25),
      z = R(-80, 5),
      r = R(1, 5);
    rock(g, x, height(x, z) - 0.7, z, r * 1.16, r * (abs(z + 51) < 8 ? 0.32 : 0.77), r * 1.2, true);
  }
  for (let i = 0; i < 55; i++) {
    const x = R(16, 34),
      z = R(-90, -7);
    g.box(
      x,
      height(x, z) + 0.09,
      z,
      R(0.5, 3.6),
      R(0.1, 0.35),
      R(0.3, 2.1),
      pick([crust, soot, ink, lip, ground[0]!, deep]),
      rand() * 6,
      R(-0.41, 0.42),
      R(-0.28, 0.43),
    );
  }
}
