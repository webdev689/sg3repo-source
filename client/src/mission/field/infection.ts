// The red growth: split tendrils arching over the mineral stalks, the flooded bundles pulled from the foredeck, and
// the growth threading the rupture and the torsion fracture at the tunnel's far end.
import type { Colour, G, Point } from '../render/g.ts';
import { height } from './ground.ts';
import { crystal } from './terrain.ts';
import { abs, cos, R, sin, vein, type V } from './kit.ts';

/** Flesh's four faces: dark and wet, and the paler cords through it. */
export const scab = ['#411326', '#842233', '#5c162b', '#270f1a'],
  marrow = ['#a46b58', '#c58c68', '#773d35', '#461924'];

// Split tendrils use connected rings. The three exposed faces alternate
// iron-black outer bark, a blood-red inner surface and an ivory seam.
export function tendril(g: Pick<G, 'quad'>, points: readonly Point[], r: number, palette: readonly Colour[]): void {
  let last: V[] | undefined;
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i]!,
      f = i / (points.length - 1),
      w = r * (1 - f * 0.96);
    const pts: V[] = [
      [x - w, y, z - w * 0.56],
      [x + w, y, z - w * 0.4],
      [x + w * 0.4, y + w * 0.3, z + w],
      [x - w * 0.27, y - w, z + w * 0.61],
    ];
    if (last) for (let j = 0; j < 4; j++) g.quad(last[j]!, last[(j + 1) % 4]!, pts[(j + 1) % 4]!, pts[j]!, palette[j]!);
    last = pts;
  }
}
/** The growth over the stalks, along the keel split, through the rupture and at the torsion fracture. */
export function infection(g: G): void {
  for (const [x, z, r] of [
    [-64, -223, 14],
    [81, -235, 10],
    [-71, -111, 11],
    [86, -87, 6],
    [-55, -96, 6],
    [57, -116, 5],
    [19, -147, 2],
    [-15, -146, 1.6],
    [-51, -101, 2],
    [19, -65, 4],
    [21, -29, 5],
    [24, -12, 7],
  ] as const) {
    const y = height(x, z);
    // Leaning half-arches close over the stalk. Rib tips stop just short of
    // the mineral skin. A second, thinner branch follows the hot edge.
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4,
        h = r * R(0.43, 1.34),
        w = R(0.41, 0.76) * r,
        dx = cos(a),
        dz = sin(a);
      const p = (u: number, b: number, q = 0): V => [
        x + dx * u * w + dz * r * q,
        y + h * b,
        z + dz * u * w - dx * r * q,
      ];
      const root = p(1, 0);
      root[1] = height(root[0], root[2]) - 0.15;
      const arc = [root, p(1.28, 0.23, 0.03), p(1.24, 0.58, 0.12), p(0.95, 0.89, 0.17), p(0.39, 1, 0.25)];
      tendril(g, arc, r * 0.165, scab);
      tendril(
        g,
        [p(1.27, 0.22, 0.05), p(1.35, 0.58, 0.12), p(1.04, 0.91, 0.18), p(0.67, 1.02, 0.22)],
        r * 0.058,
        i % 3 ? marrow : vein,
      );
      const a0 = arc[1]!,
        b = p(2.1, 0.28, 0.15),
        c = p(2.86, 0.25, 0.31);
      for (const v of [b, c]) {
        if (abs(v[0]) < 46 && v[2] > -144 && v[2] < -86) {
          if (z < -143) v[2] = -144;
          else v[0] = Math.sign(x) * 46;
        }
        v[1] = height(v[0], v[2]) + 0.013;
      }
      if (c[2] > -125 || c[2] < -135) tendril(g, [a0, b, c], r * 0.078, scab);
    }
  }
  // An exposed keel split. Flooded bundles pull from the foredeck along
  // the fitted armor. All exposed lengths remain outside the doorway.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = s * (9.6 + i * 0.61),
        z = -87.67 - i * 0.036;
      const p: V[] = [
        [x, 0, z],
        [x - s, 0.72, z],
        [x - s * R(0.6, 2), R(1, 3.2), z],
        [x - s * R(0.2, 2.4), R(3.8, 6.18), z],
        [x - s * (i * 0.47 + 1), R(5.36, 6.67), z],
        [x - s * R(2.1, 4.5), R(6.28, 9.8), -86.48],
      ];
      tendril(g, p, 0.42, scab);
      const a = p[2]!,
        b: V = [x - s * R(1.5, 2.6), R(3.22, 4.02), z - 0.09],
        c: V = [x - s * R(2.6, 3.24), R(4.18, 5.93), z - 0.18];
      tendril(g, [a, b, c], 0.166, marrow);
      crystal(g, x, 0.06, z - 0.28, R(0.36, 2.8), 0.27, R(-1, 0.7), -0.61, false);
    }
  }
  for (let i = 0; i < 20; i++) {
    const s = i % 2 ? 1 : -1,
      x = R(7, 14),
      z = -45.5 + s * 4.06;
    const y = R(3.6, 9.1),
      a: V = [x, 3, z],
      b: V = [x + 0.41, y, z - s * R(0.3, 1.1)],
      c: V = [x + 1, y + 0.8, z - s * R(0.31, 0.78)],
      d: V = [x + 0.42, R(9.87, 13.2), z];
    tendril(g, [a, b, c, d], R(0.19, 0.49), scab);
    tendril(g, [b, [x, y + 0.15, z - 1.16 * s], [x - 0.47, y + 0.92, z - 1.4 * s]], 0.127, marrow);
  }
  // A torsion fracture at the far end of the tunnel. The rail looks through
  // this opening before descending to the wreck's interior.
  for (let i = 0; i < 13; i++) {
    const z = -49.5 + i * 0.57,
      k = 0.23 + sin(i * 4) * 0.13;
    g.rod([6.7, 5, z], [6.7, 11, z + k], 0.126, '#111419', 4);
    g.rod([6.71, 10, z], [6.71, 11, z + k], 0.129, i % 4 ? '#49322b' : '#c57842', 4);
    const x = R(6.81, 8.45),
      y = R(7, 12);
    tendril(
      g,
      [
        [x, 3.2, z],
        [x - 0.34, 4, z + 0.56],
        [x - 0.26, 4.5, z + 0.71],
        [x - 0.32, y * 0.73, z + R(-0.89, 1.11)],
        [x - 0.41, y * 0.87, z + R(-0.91, 1.31)],
        [6.8, y, z + 0.23],
      ],
      0.42,
      scab,
    );
    if (i % 3 === 2) crystal(g, x - 0.12, 3.4, z, R(1.09, 3.5), 0.35, 0.25, 0.71, true);
  }
}
