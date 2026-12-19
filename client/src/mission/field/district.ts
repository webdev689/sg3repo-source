// The broken city around the basin: the collapsed district's towers, the relay district's faced blocks and the high
// tramways that ran off their spans.
import type { G } from '../render/g.ts';
import { height } from './ground.ts';
import { abs, cos, lerpPoint, min, PI, pick, R, rand, sin, type V } from './kit.ts';
import { facade } from './paint.ts';

/** The collapsed district's 28 towers. */
export function district(g: G): void {
  // The district to the east collapsed first. Upper stories shear away from
  // a chamfered lift core and missing floors expose the hanging service grid.
  const blocks = [
    [-108, -201, 7, 39],
    [-98, -203, 6, 47],
    [-50, -187, 4, 22],
    [-52, -213, 3, 31],
    [17, -207, 5, 27],
    [32, -213, 4, 22],
    [48, -212, 7, 41],
    [57, -205, 4, 26],
    [78, -211, 8, 57],
    [91, -210, 6, 45],
    [100, -186, 4, 22],
    [123, -169, 7, 42],
    [120, -63, 8, 65],
    [132, -68, 7, 51],
    [123, -39, 5, 36],
    [121, -24, 8, 39],
    [-83, -17, 6, 44],
    [-94, -23, 10, 58],
    [-67, -33, 5, 32],
    [-67, -5, 4, 31],
    [-57, 26, 8, 44],
    [-41, 43, 6, 31],
    [-27, 48, 4, 38],
    [11, 67, 11, 65],
    [37, 63, 7, 39],
    [43, 52, 5, 32],
    [53, 51, 7, 53],
    [74, 41, 6, 37],
  ] as const;
  for (const [east, north, r, h] of blocks) {
    const x = east * 1.38,
      z = north < -150 ? north - 107 : north * 1.3 + 29;
    const a = R(0, 0.54),
      u = cos(a),
      v = sin(a),
      dx = R(-0.18, 0.08),
      dz = R(-0.1, 0.05),
      b = height(x, z) - 4;
    const pt = (i: number, y: number, f = 1): V => {
      const [ox, oz] = (
        [
          [1, 0.66],
          [0.66, 1],
          [-0.66, 1],
          [-1, 0.66],
          [-1, -0.66],
          [-0.66, -1],
          [0.66, -1],
          [1, -0.66],
        ] as const
      )[i % 8]!;
      return [x + (u * ox + v * oz) * r * f + dx * y, b + y, z + (-v * ox + u * oz) * r * f + dz * y];
    };
    const crest = Array.from({ length: 8 }, () => R(0.67, 1.08) * h);
    for (let i = 0; i < 8; i++) {
      const a = crest[i]!,
        s = crest[(i + 1) % 8]!,
        ca = pt(i, a),
        cb = pt(i + 1, s);
      g.quad(pt(i, 0), pt(i + 1, 0), cb, ca, pick(['#363237', '#20262b', '#302f34', '#454144', '#50484a']));
      g.tri(ca, cb, pt(i + 3, min(a, s) * 0.8), '#20232a');
      if (i % 2) {
        for (let y = 9; y < min(a, s) - 1.4; y += 3.45) {
          const q = pt(i, y, 1.009),
            w = pt(i + 1, y, 1.009);
          g.quad(q, w, pt(i + 1, y + 1.18, 1.009), pt(i, y + 1.18, 1.009), '#111c22');
          if (rand() < 0.095) {
            const c = lerpPoint(q, w, 0.2),
              e = lerpPoint(q, w, 0.43);
            g.quad(
              c,
              e,
              lerpPoint(e, pt(i + 1, y + 1, 1.024), 0.73),
              lerpPoint(c, pt(i, y + 1, 1.024), 0.73),
              '#b0623e',
            );
          }
        }
      } else {
        g.quad(pt(i, 1, 1.007), pt(i + 1, 1, 1.007), pt(i + 1, s, 1.007), pt(i, a, 1.007), '#4f4a47');
        const k = pt(i, a + R(1, h * 0.14));
        g.tri(ca, k, lerpPoint(ca, cb, 0.22), '#181e23');
      }
    }
    const top: V = [x + dx * h, b + h * 0.98, z + dz * h];
    g.rod([x, b, z], top, r * 0.34, '#20272a', 5);
    if (h > 41) g.rod(top, [top[0] + dx * 8, top[1] + 9, top[2] + dz * 8], 0.29, '#25272b', 3);
  }
}

/** The relay district's 22 faced blocks and the three broken tramways. */
export function viaduct(g: G): void {
  const coal = '#191e26',
    iron = '#313740',
    ash = '#70635b',
    copper = '#9d6344';
  // Interlocked setbacks and a bisected corner stairwell. Floors above the
  // shear point recede in pairs. The exposed lift continues past the roof.
  const tiles = Array.from({ length: 4 }, (_, i) => facade(i));
  const cluster = [
    [-84, -190, 20, 22, 0.16, 0],
    [-54, -191, 19, 16, 0.26, 3],
    [-38, -222, 19, 40, -0.1, 1],
    [-9, -224, 24, 59, -0.23, 1],
    [9, -225, 11, 36, 0.11, 2],
    [44, -188, 20, 36, -0.27, 0],
    [55, -186, 17, 33, -0.32, 2],
    [102, -171, 17, 59, -0.16, 2],
    [105, -140, 22, 52, 0.29, 1],
    [113, -112, 13, 73, 0.08, 0],
    [122, -112, 27, 46, 0.16, 2],
    [94, -58, 24, 36, 0.13, 3],
    [101, -35, 15, 44, 0.41, 0],
    [85, 9, 20, 31, 0.05, 1],
    [70, 18, 15, 29, 0.2, 3],
    [28, 50, 16, 42, 0.06, 1],
    [-31, 41, 16, 38, 0.02, 0],
    [-48, 16, 15, 27, 0.18, 2],
    [-41, -31, 22, 47, 0.35, 3],
    [-71, -60, 19, 54, -0.44, 2],
    [-89, -67, 22, 65, 0.23, 0],
    [-87, -90, 26, 41, 0.31, 1],
  ] as const;
  for (const [east, north, width, h, ang, id] of cluster) {
    const x = east * 1.61,
      z = north < -150 ? north - 109 : north * 1.3 + 28;
    const dx = R(-0.1, 0.2),
      dz = R(-0.06, 0.12),
      level = height(x, z) - 6,
      sy = sin(ang),
      cy = cos(ang);
    const pt = (u: number, v: number, a: number): V => [
      x + cy * u + sy * a + dx * v,
      level + v,
      z + cy * a - sy * u + dz * v,
    ];
    const ring = (u: number, v: number, f = 1): V => {
      const a = (u * PI) / 4 + PI * 0.125;
      const k = (v: number): number => Math.sign(v) * (abs(v) < 0.65 ? 0.62 : 1),
        i = k(cos(a)),
        j = k(sin(a));
      return pt(i * width * 0.44 * f, v, j * width * 0.34 * f);
    };
    const cut = h * R(0.59, 0.85);
    const color = pick([iron, ash, '#414247', '#66564a']);
    for (let i = 0; i < 8; i++) {
      const a = (v: number, f?: number): V => ring(i, v, f),
        b = (v: number, f?: number): V => ring(i + 1, v, f);
      if (i % 2 === 1) {
        g.tile(tiles[(id + i) % 4]!, a(cut), b(cut), b(0), a(0));
        const edge = (f: number): V => lerpPoint(a(cut, 1.03), b(cut, 1.03), f);
        for (const j of [0.07, 0.43, 0.92]) {
          const p = lerpPoint(a(0, 1.03), b(0, 1.03), j);
          g.rod(p, edge(j), width * 0.017, iron, 3);
        }
      } else g.quad(a(0), b(0), b(cut), a(cut), color);
      g.tri(a(cut), b(cut), pt(0, cut, 0), coal);
      g.quad(a(cut - 1.4, 1.06), b(cut - 1.4, 1.06), b(cut, 1.06), a(cut, 1.06), ash);
      const tip = h * R(0.77, 1.1);
      g.tri(a(cut), b(cut), a(tip, 0.84), color);
      if (i % 2 === 0) g.rod(a(cut), a(tip, 0.84), 0.24, coal, 3);
      if (i % 2 === 0 && rand() < 0.33) g.rod(a(tip, 0.84), a(tip + R(1, 6), 0.85), 0.11, ash, 3);
      for (let j = 0; j < 3; j++) {
        const y = cut + j * 3.23;
        if (y > h - 1 || y > tip - 2) break;
        const p = a(y, 0.89),
          q = b(y, 0.89),
          t = pt(0, y, 0);
        g.tri(p, q, t, coal);
        g.quad(p, q, b(y + 0.46, 0.89), a(y + 0.46, 0.89), ash);
      }
    }
    const top = h * R(1.01, 1.27);
    if (id === 3 || id === 2) {
      // The cut-open wall of the oxygen plant exposes both wet cylinders.
      for (const u of [-1, 1]) {
        const v = top + (u > 0 ? -5 : 2),
          f = u * width * 0.134;
        g.rod(pt(f, cut - 4, 0), pt(f, v, 0), width * 0.1, coal, 6);
        for (let j = 0; j < 4; j++) {
          const k = v - j * 2.3;
          if (k > cut - 0.2) g.rod(pt(f, k, 0), pt(f, k - 0.66, 0), width * 0.112, j === 0 ? copper : iron, 6);
        }
      }
      for (let i = 0; i < 3; i++) {
        g.rod(
          pt(-width * 0.29, top - 9.7 + i * 2.11, width * 0.03),
          pt(width * 0.16, top + i * 1.18, width * 0.22),
          0.21,
          iron,
          4,
        );
      }
    } else if (id === 1) {
      // Fin-roof service blocks. Narrow spires remain over the high lift.
      for (const i of [-1, 1]) {
        const k = width * 0.24 * i,
          y = top + i * 5;
        g.rod(pt(k, cut - 3, 0), pt(k, y + 2, 0), 0.69, ash, 5);
        g.rod(pt(k, y + 2, 0), pt(k, y + 11, 0), 0.17, coal, 5);
        g.quad(pt(k, cut - 1, 0), pt(0, cut - 1, 0), pt(0, y - 6, 0), pt(k, y, 0), iron);
        g.tri(pt(k, cut - 1, 0), pt(k, cut - 1, i * width * 0.25), pt(k, y, 0), ash);
        if (i < 0) g.rod(pt(k, y + 10, 0), pt(k, y + 11, 0), 0.27, '#f37148', 4);
      }
      g.rod(pt(0, cut - 3, 0), pt(0, top - 2, 0), width * 0.13, coal, 5);
    } else {
      g.rod(pt(0, cut - 3, 0), pt(0, top, 0), width * 0.19, iron, 6);
      for (const a of [0, 0.4, 0.8]) g.rod(pt(0, top - a * 8, 0), pt(0, top - 0.63 - a * 8, 0), width * 0.217, coal, 6);
    }
    if (id === 3) {
      g.rod(pt(0, top, 0), pt(0, top + 9, 0), 0.24, iron, 4);
      g.rod(pt(0, top + 8, 0), pt(0, top + 9, 0), 0.34, '#ef673a', 4);
    }
  }
  // A second, high tramway. Only the landside cradle and trailing cables
  // survive where the car ran off the span into the embankment.
  for (const [x, z, angle, n] of [
    [-108, -265, -0.13, 7],
    [105, -203, -1.28, 7],
    [-91, -47, -0.67, 7],
  ] as const) {
    const pt = (u: number, v: number, k = 0): V => [
      x + u * cos(angle) + k * sin(angle),
      v + u * 0.023,
      z - u * sin(angle) + k * cos(angle),
    ];
    for (let i = 0; i < n; i++) {
      const u = i * 16,
        y = 19.34;
      g.rod(pt(u, -1), pt(u, y), 0.73, iron, 5);
      for (const s of [-1, 1]) {
        g.rod(pt(u, 13.41), pt(u + 3.8 * s, y), 0.36, ash, 4);
        g.rod(pt(u, 16.17, s * 0.41), pt(u, 20, s * 2.17), 0.38, coal, 4);
        if (i === n - 1) continue;
        if (i === 2 || i === 4) {
          g.rod(pt(u, y, s * 1.7), pt(u + R(4.5, 7.9), 11, s * 1.6), 0.27, iron, 4);
          let prev = pt(u, y, s * 1.8);
          for (let m = 1; m <= 7; m++) {
            const q = m / 7,
              b = pt(u + q * 16, y - (s === 1 ? 6 : 9) * sin(PI * q), s * 1.8);
            g.rod(prev, b, 0.11, coal, 3);
            prev = b;
          }
        } else {
          g.rod(pt(u, y, s * 1.69), pt(u + 16, y, s * 1.69), 0.73, coal, 5);
          g.rod(pt(u, y + 0.54, s * 1.69), pt(u + 16, y + 0.54, s * 1.69), 0.31, copper, 4);
          g.quad(pt(u, y - 0.3), pt(u + 16, y - 0.3), pt(u + 16, y - 0.3, s * 1.69), pt(u, y - 0.3, s * 1.69), iron);
        }
      }
    }
  }
}
