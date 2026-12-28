// The distribution cabinet is the circuit's hit volume in the exercise.
// All local Z distances run along the road, +X to the driver's right.
import type { Camera, FieldG, Point } from '../../client/src/mission/render/g.ts';
import { Brush, STYLE, type V } from '../../client/src/mission/ordnance/kit.ts';

export function roadAxes(origin: Camera, grade: (x: number, z: number) => number) {
  const c = Math.cos(origin.yaw),
    s = Math.sin(origin.yaw);
  const anchor = (x: number, z: number) => ({ x: origin.x + c * x + s * z, z: origin.z + s * x - c * z });
  const ground = (x: number, z: number) => {
    const a = anchor(x, z);
    return grade(a.x, a.z);
  };
  function point(x: number, z: number, y = ground(x, z)): Point {
    const a = anchor(x, z);
    return [a.x, y, a.z];
  }
  return { anchor, ground, point, origin };
}
export type Axes = ReturnType<typeof roadAxes>;
const poles = [
  [-5.9, 4],
  [5.9, 15],
  [-5.9, 28],
  [5.9, 42],
  [-5.9, 57],
] as const;
export function canopy(a: Axes) {
  const { origin } = a,
    c = Math.cos(origin.yaw),
    s = Math.sin(origin.yaw),
    roof = a.ground(6, 25) + 3.52;
  return (x: number, y: number, z: number) => {
    const u = x - origin.x,
      v = z - origin.z,
      across = c * u + s * v,
      along = s * u - c * v;
    return y < roof && across >= 4.2 && across <= 12.65 && along >= 20.9 && along <= 29.1;
  };
}
export function substation(g: FieldG, axis: Axes, live: boolean, off: number, t: number, steady: boolean) {
  const { point, ground, origin } = axis;
  const steel = 0x404c4b,
    black = 0x212929,
    ivory = 0xbfb6a0,
    rust = 0x975532,
    safety = 0xe7a549;
  const level = ground(6, 25) + 0.12;
  function box(x: number, z: number, y: number, w: number, h: number, d: number, col: number) {
    g.box(...point(x, z, y), w, h, d, col, -origin.yaw);
  }
  g.cache(
    'juniper-cutover',
    () => {
      const room = (x: number, z: number, y: number, w: number, h: number, d: number, col: number) =>
        box(x, z, y + level, w, h, d, col);
      room(9.3, 25, -0.6, 6.7, 1.2, 8.7, 0x656764);
      room(9.3, 25, 3.53, 7, 0.34, 9, black);
      room(9.3, 25, 3.75, 7.16, 0.17, 9.18, 0x898475);
      for (const z of [21, 29]) {
        room(9.3, z, 1.74, 6.4, 3.48, 0.32, 0x787962);
        room(9.3, z, 2.7, 6.48, 0.37, 0.38, rust);
        for (let i = 0; i < 7; i++) room(6.23 + 1.015 * i, z, 1.65, 0.12, 3.3, 0.46, steel);
      }
      room(12.36, 25, 1.72, 0.28, 3.44, 8, steel);
      for (let j = 0; j < 5; j++) {
        room(12.13, 22.27 + j * 1.31, 1.23, 0.39, 2.46, 1.23, black);
        room(11.89, 22.27 + j * 1.31, 1.52, 0.17, 1.66, 1.06, 0x647576);
        for (let i = 0; i < 6; i++) room(11.78, 22.27 + j * 1.31, 1.82 + i * 0.064, 0.1, 0.026, 0.75, black);
        room(11.78, 22.27 + j * 1.31, 1.2, 0.08, 0.19, 0.5, ivory);
      }
      for (let i = 0; i < 9; i++) {
        const z = 21 + i;
        if (i < 4 || i > 5) {
          room(6.15, z, 1.68, 0.25, 3.36, 0.17, steel);
          room(6.1, z, 1.8, 0.29, 0.22, 0.21, safety);
        }
        if (i < 8) room(9.2, z, 3.25, 6.3, 0.15, 0.07, steel);
        if (i < 8 && (i < 2 || i >= 6)) {
          room(6.18, z + 0.5, 0.6, 0.19, 1.2, 1, 0x68716b);
          room(6.18, z + 0.5, 1.15, 0.22, 0.12, 1, rust);
        }
      }
      for (const z of [23.45, 26.55]) {
        room(8.88, z, 0.72, 1.28, 1.44, 0.75, steel);
        room(8.88, z, 1.42, 1.35, 0.08, 0.79, safety);
        g.rod(point(9.26, z, level + 1.4), point(9.26, z, level + 3.52), 0.17, rust, 8);
      }
      for (let i = 0; i < 3; i++) {
        room(10.8, 22.66 + i * 0.62, 4.28, 0.52, 1.11, 0.48, steel);
        room(10.8, 22.66 + i * 0.62, 4.85, 0.62, 0.12, 0.57, black);
      }
      // Keep the walkway open. The worker uses the same footprint for rain and exposure.
      room(5.22, 25, 3.31, 2.06, 0.13, 8.1, steel);
      for (const z of [21.3, 23.1, 26.9, 28.7])
        g.rod(point(6.09, z, level + 2.47), point(4.41, z, level + 3.27), 0.062, black, 4);
      room(6, 25, 3.04, 0.25, 0.61, 8.35, steel);
      room(5.83, 25, 3.04, 0.1, 0.16, 8.4, safety);
      // A slack return cable follows the line. The arc is piecewise linear for stable silhouettes.
      for (const side of [-1, 1]) {
        let prev: Point | undefined;
        for (const [x, z] of poles) {
          if (Math.sign(x) !== side) continue;
          const y = ground(x, z),
            cap = point(x, z, y + 5.86);
          box(x, z, y + 2.58, 0.16, 6.61, 0.16, steel);
          box(x, z, y + 0.62, 0.32, 1.55, 0.31, black);
          for (const dy of [0.84, 1.14]) box(x, z, y + dy, 0.34, 0.14, 0.34, safety);
          box(x - side * 0.87, z, y + 5.6, 1.86, 0.115, 0.13, black);
          box(x - side * 1.6, z, y + 5.46, 1.11, 0.22, 0.52, steel);
          g.rod(point(x, z, y + 4.67), point(x - side * 0.89, z, y + 5.6), 0.053, steel, 5);
          if (prev) {
            let src = prev;
            for (let i = 1; i <= 6; i++) {
              const k = i / 6;
              const end: Point = [
                prev[0] + (cap[0] - prev[0]) * k,
                prev[1] + (cap[1] - prev[1]) * k - 4 * k * (1 - k) * 1.43,
                prev[2] + (cap[2] - prev[2]) * k,
              ];
              g.rod(src, end, 0.024, black, 4);
              src = end;
            }
          }
          prev = cap;
        }
      }
      const base = ground(5, 25);
      box(5, 25, base + 0.78, 0.68, 1.66, 0.91, black);
      box(5, 25, base + 1.12, 0.73, 0.88, 0.99, 0x956432);
      for (let i = 0; i < 3; i++) box(5, 24.496, base + 1.36 - i * 0.11, 0.51, 0.061, 0.032, black);
      for (const z of [20.55, 29.45]) {
        box(5.8, z, ground(5.8, z) + 0.41, 0.19, 1.12, 0.19, safety);
        box(5.8, z, ground(5.8, z) + 0.73, 0.22, 0.23, 0.23, black);
      }
    },
    'r4/' + origin.x,
  );
  const b = g.strikes ? new Brush(g.strikes) : undefined;
  for (const [x, z] of poles) {
    const h = ground(x, z) + 5.33,
      px = x - Math.sign(x) * 1.6;
    box(px, z, h, 0.94, 0.05, 0.45, live ? 0xffe3ac : 0x373c39);
    if (!live) continue;
    const p = point(px, z, h - 0.08);
    g.light(p[0], p[1] - 1.7, p[2], 0xffbe76, 1.05, 9.4, 'muzzle');
    b?.glow(p, 0.78, [1, 0.74, 0.42], 0.6);
    if (g.cam.visualTier !== 0) b?.ribbon(p, point(px, z, h - 4.9), 0.21, 1.95, [1, 0.86, 0.61], 0.058, true);
  }
  const lamp = live ? 0xb7fcff : 0xff4119,
    tint: V = live ? [0.6, 1, 1] : [1, 0.14, 0.036];
  for (const z of [22.5, 27.5]) {
    box(6.8, z, level + 3, 0.22, 0.11, 1.8, lamp);
    const p = point(6.8, z, level + 2.83);
    g.light(...p, lamp, live ? 1.13 : 1.42, 6.95, 'muzzle');
    b?.glow(p, 0.93, tint, 0.56);
    for (let i = 0; i < 3; i++) box(11.76, z + i * 0.25, level + 1.1, 0.08, 0.06, 0.13, lamp);
  }
  const p = point(5, 24.47, ground(5, 25) + 0.98);
  box(5, 24.47, p[1], 0.4, 0.155, 0.06, live ? 0x63fdeb : 0x291e18);
  if (live) b?.glow(p, 0.22, [0.25, 1, 0.93], 0.75);
  else if (b && !steady && off < 8) {
    const phase = (t * 1.35) % 1;
    for (let i = 0; i < 9 && phase < 0.47; i++) {
      const q = (d: number): Point => [
        p[0] + Math.sin(9 * i) * d,
        p[1] + (2 + Math.sin(i) * 1.5) * d - 9 * d * d,
        p[2] + Math.cos(13 * i) * d * 2,
      ];
      b.streak(q(phase), q(phase + 0.048), 0.009, 0.9, STYLE.streak, i, 1, [1, 0.73, 0.39]);
    }
  }
}
