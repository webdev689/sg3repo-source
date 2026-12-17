// The wreck's damage: fallen fragments, torn conductors, ruptured seams, the twisted spars, the split busbars, the
// toppled panels and the broken ceiling vents.
import type { G, Point } from '../render/g.ts';
import { brass, plate } from './insignia.ts';
import type { P3 } from './kit.ts';
import {
  PI,
  TAU,
  abs,
  black,
  cold,
  copper,
  cos,
  dark,
  edge,
  floor,
  iron,
  mix,
  rope,
  seed,
  sin,
  steel,
  warm,
  wire,
} from './kit.ts';
import { skin } from './skins.ts';
import { markFloor, stamp } from './stamps.ts';

// Beveled fragments preserve the direction of impact. No body belongs to
// Deep Reach. Casualties are the search team and are supplied by gameplay.
/** Eighteen fragments against side `s` of a `w`-wide hall about `z`. */
export function debris(g: G, s: number, z: number, w: number): void {
  const rand = seed(floor((z * 971 + 17) * s));
  for (let i = 0; i < 18; i++) {
    const x = s * (w - 0.72 - rand() ** 2 * 2.7),
      v = z + rand() * 3 - 1.5;
    const q = (0.07 + rand() ** 2 * 0.33) * (abs(x) > w - 1.24 ? 1.43 : 0.62);
    const a = rand() * TAU,
      p: P3 = [x + q * 0.28, q * 0.31, v + q * 0.13];
    if (i % 3 === 2) {
      const color = i === 5 ? edge : i === 8 ? copper : plate;
      g.box(x, 0.031 + q * 0.04, v, q * 1.66, 0.034, q * 0.82, color, a, 0.09, -0.061);
      g.box(x, 0.051 + q * 0.04, v, q * 1.14, 0.041, q * 0.49, black, a, 0.09, -0.061);
      continue;
    }
    let prev: P3 | undefined;
    for (let j = 0; j < 5; j++) {
      const b = a + (TAU * j) / 4,
        pt: P3 = [x + q * cos(b), 0.014, v + q * 0.73 * sin(b)];
      if (prev) g.tri(prev, pt, p, [dark, iron, black, plate, copper, edge][floor(rand() * 6)]!);
      prev = pt;
    }
  }
}

/** The torn conductor bundle hanging from the ceiling at `e` in a `w`-wide, `h`-tall hall. */
export function cables(g: G, e: Point, w: number, h: number): void {
  const [x, y, z] = e,
    s = x < 0 ? -1 : 1,
    rand = seed(floor(z * 1171));
  for (let i = 0; i < 4; i++) {
    const cable = i === 0 ? black : i === 1 ? '#824931' : i === 2 ? '#1b252d' : '#324553';
    const q = i === 0 ? 1 : rand(),
      f = q * (h - y);
    const pt: P3 = [x + (rand() - 0.5) * i * 0.38, h - f, z + (rand() - 0.5) * i * 0.32];
    const P: P3 = [s * (w - 1.13), h - 0.12, z - 0.83 + i * 0.3],
      T = mix(P, pt, 0.24),
      U = mix(P, pt, 0.58),
      V = mix(P, pt, 0.84);
    T[1] -= 0.1;
    T[2] -= 0.3;
    U[0] += 0.29 * s;
    V[0] += 0.14 * s;
    wire(g, [P, T, U, V, pt], i === 3 ? 0.057 : 0.032, cable);
    if (i < 3) g.rod(pt, [pt[0] + 0.014, pt[1] - 0.084, pt[2] - 0.024], 0.017, i === 0 ? cold : brass, 4);
  }
  for (let i = 0; i < 3; i++) {
    const points: P3[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k * 0.1;
      points.push([
        s * (w - 1.22 - 0.44 * sin(t * PI) - i * 0.24),
        h - 0.09 - (0.36 + 0.46 * i) * 4 * t * (1 - t),
        z - 2.6 + t * 5.2,
      ]);
    }
    wire(g, points, i === 1 ? 0.061 : 0.029, i === 1 ? black : i === 0 ? copper : plate);
  }
}

// Bent plating around a longitudinal seam. Each side of the tear has
// independent overlapping plates, copper, charring and split conduits.
/** The ruptured seam on side `s` of a `w`-wide hall at `z`. */
export function rupture(g: G, s: number, z: number, w: number): void {
  const rand = seed(floor(z * 21.9)),
    X = (u: number, v: number, d: number): P3 => [s * (w - u), v + 2.01, z + d];
  let prev: [P3, P3, P3, P3] | undefined;
  for (let j = 0; j <= 10; j++) {
    const d = (j - 5) * 0.22,
      r = sin(PI * j * 0.1);
    const l = -0.26 + r * (rand() - 0.64) * 1.37,
      h = 0.19 + r * (0.37 + rand() * 0.46);
    const curr: [P3, P3, P3, P3] = [
      X(0.021, h + 0.12, d),
      X(0.11 + r * 0.21, h, d),
      X(0.081, l, d),
      X(0.018, l - 0.18, d),
    ];
    if (prev) {
      g.quad(prev[0], curr[0], curr[3], prev[3], black);
      g.quad(prev[1], curr[1], curr[2], prev[2], j % 2 ? '#1c1b21' : '#14171e');
      g.quad(prev[0], curr[0], curr[1], prev[1], j % 3 ? iron : edge);
      g.quad(prev[3], curr[3], curr[2], prev[2], j % 2 ? plate : dark);
      const peak = X(0.51 * r + 0.14, h + 0.19 + rand() * 0.34, d - 0.1);
      g.tri(curr[1], prev[1], peak, j % 3 ? plate : edge);
      if (j === 3 || j === 4 || j === 8) g.tri(curr[2], prev[2], X(0.5, l - 0.28, d - 0.12), steel);
    }
    prev = curr;
  }
  for (let j = 0; j < 4; j++) {
    const p = X(0.34, -0.14 + 0.18 * j, -1.04),
      q = X(0.29, 0.04 + 0.13 * j, 0.99);
    const c = j === 1 ? copper : j === 3 ? iron : black;
    wire(g, [p, X(0.44, 0.07 * j - 0.26, -0.35), X(0.41, j * 0.157 - 0.21, 0.4), q], 0.041 + 0.012 * j, c);
    g.rod(X(0.32, -0.08 + 0.17 * j, -1.02), X(0.34, -0.15 + 0.16 * j, -0.93), 0.078, steel);
  }
  for (let k = 0; k < 8; k++) {
    const d = rand() * 1.22 - 0.61,
      u = rand() * 0.56 - 0.15;
    g.rod(X(0.43, u, d), X(0.43, u - 0.04, d + 0.158 * rand()), 0.014, k === 2 ? warm : '#be5636', 4);
  }
  for (let i = 0; i < 3; i++) {
    const a = rand() * 0.88 - 0.44,
      b = rand() * 0.74 - 0.37,
      c = 2.12 + rand() * 0.45;
    wire(
      g,
      [X(0.38, 0.27, a), X(0.51, -0.11, b), X(0.43, -0.66 - i * 0.13, b + 0.24), X(0.61, -c * 0.51, b + 0.09)],
      0.019,
      i === 1 ? brass : dark,
    );
  }
}

/** The torsion at `z`: a bent spar through the torn ceiling and a buckled post on the far side from `s`. */
export function crossing(g: G, z: number, s: number): void {
  // Torsion in the pressure hull. Tear in the ceiling exposes a bent spar.
  for (let i = 0; i < 3; i++) {
    const x = s * (1.9 - i * 0.28),
      k = 0.66 - 0.05 * i,
      d = z + i * 0.27;
    g.box(x, 3.89 + i * 0.08, d, 3.76, 0.15, 0.16, i === 1 ? iron : dark, 0, 0, -s * k);
  }
  const x = -s * 3.36;
  g.box(x, 1.33, z, 0.41, 3.27, 0.53, iron, 0, 0, -s * 0.16);
  g.box(x, 1.33, z + 0.29, 0.25, 3.25, 0.06, plate, 0, 0, -s * 0.16);
  for (let i = -1; i < 2; i++)
    g.box(x + s * 0.089, 1.91 + i * 0.19, z + 0.33, 0.23, 0.084, 0.035, brass, 0, 0, -s * 0.16);
}

// Meters of bent busbar and punched-through fasteners protrude beneath the
// skin. The double taper exposes actual strata at a glancing camera angle.
/** The split busbar under the torn blanket on side `s` of a `w`-wide hall at `z`. */
export function splitBus(g: G, s: number, z: number, w: number): void {
  const r = seed(floor(abs(187 * z))),
    X = (u: number, v: number, d: number): P3 => [s * (w - u), v, z + d];
  g.tile(stamp(7), X(0.03, 3.55, -1.94), X(0.03, 3.55, 1.94), X(0.03, 0.56, 1.94), X(0.03, 0.56, -1.94));
  for (const sign of [-1, 1]) {
    const u = 1.42 * sign,
      at = (d: number, v: number, a: number) => X(d, v, u + sign * a);
    g.quad(at(0.11, 0.83, 0), at(0.09, 3.19, 0), at(0.38, 3.23, 0.23), at(0.68, 0.68, 0.28), iron);
    g.quad(at(0.68, 0.68, 0.28), at(0.38, 3.23, 0.23), at(0.42, 2.96, 0.32), at(0.59, 0.73, 0.38), edge);
    for (let i = 0; i < 4; i++) {
      const v = 1.03 + i * 0.49;
      g.rod(at(0.26, v, -0.09), at(0.41, v + 0.04, 0.167), 0.057, black, 5);
      g.rod(at(0.38, v + 0.04, 0.132), at(0.43, v + 0.06, 0.171), 0.066, brass, 5);
    }
    for (let i = 0; i < 3; i++) {
      const v = 1.09 + i * 0.67;
      g.tri(
        at(0.12, v, -0.03),
        at(0.14, v + 0.42, 0.03),
        at(0.27 + r() * 0.25, v + 0.37 * r(), -0.48 * r()),
        i % 2 ? copper : steel,
      );
    }
  }
  // Fallen glass and a broken wall rib, tangential to the hull.
  for (let i = 0; i < 7; i++) {
    const u = 0.5 + r() * 0.7,
      v = r() * 1.7 - 1;
    g.tri(X(u, 0.03, v), X(u + 0.23, 0.037, v + 0.07), X(u + 0.16, 0.083, v + 0.37), i % 2 ? edge : '#86acac');
  }
  markFloor(g, 0, s * (w - 1.01), z, 2.44, 3.91, s * 0.15, 0.018);
}

/** The toppled instrument panel on side `s` at `z`, its screen still lit. */
export function knockedOver(g: G, s: number, z: number): void {
  const X = (u: number, v: number, d: number): P3 => [s * (4 - u), v, z + d];
  // The main panel slid away on one hinge. A ragged bundle still feeds it.
  g.box(...X(0.59, 0.36, 0), 0.81, 0.59, 1.75, dark, 0, 0.08, 0);
  g.box(...X(0.7, 0.32, 0), 0.8, 0.29, 1.81, iron, 0, 0.08, 0);
  g.box(...X(0.79, 0.75, 0), 0.87, 0.18, 1.99, black, 0, 0.16, s * 0.33);
  // Compute the display plane from its bezel rotation. The screen must sit
  // just above the housing on both the folded and exposed corners.
  const face = (u: number, d: number, offset = 0.009) =>
    X(
      u,
      0.75 + 0.09 / (cos(0.16) * cos(0.33)) + ((0.79 - u) * Math.tan(0.33)) / cos(0.16) - d * Math.tan(0.16) + offset,
      d,
    );
  g.tile(
    skin('screen', 1),
    face(0.405, -0.846 * s),
    face(0.405, 0.846 * s),
    face(1.132, 0.846 * s),
    face(1.132, -0.846 * s),
  );
  g.quad(X(0.44, 0.83, -0.864), X(0.43, 0.59, 0.865), X(1.15, 0.41, 0.875), X(1.15, 0.657, -0.87), edge);
  for (const u of [0.45, 1.11]) g.rod(face(u, -0.87), face(u, 0.87), 0.033, copper, 5);
  g.tile(stamp(9), X(0.17, 1.47, -0.94), X(0.17, 1.47, 0.94), X(0.17, 1.27, 0.94), X(0.17, 1.27, -0.94));
  for (let i = 0; i < 4; i++) {
    const d = 0.91 - i * 0.21;
    wire(
      g,
      [
        X(0.07, 1.26, d),
        X(0.53, 1.26, d - 0.14),
        X(1, 1.22, d - 0.124),
        X(1.23, 0.72, d + 0.14),
        X(1.25, 0.147, d + 0.16),
      ],
      0.027 + i * 0.006,
      i === 1 ? copper : i === 3 ? iron : black,
    );
  }
  for (let i = 0; i < 2; i++) {
    const d = i ? 0.58 : -0.57;
    g.rod(X(0.13, 0.62, d), X(0.44, 1.01, d), 0.063, plate, 5);
  }
  markFloor(g, 0, s * 2.88, z, 2.7, 3.36, 0, 0.013);
}

/** The broken vent `[s, z, w, h]`: its housing, fractured louvres and the hoses hanging from it. */
export function brokenVent(g: G, [s, z, w, h]: readonly [number, number, number, number]): void {
  const k = h > 5 ? 1.64 : 1;
  const p = (u: number, v: number, d: number): P3 => [s * (w + k * u), h + k * v, z + d * k];
  const rand = seed(floor(z * 719));
  g.box(...p(0, 0, 0), 1.53 * k, 0.192 * k, 2.03 * k, black);
  g.box(...p(0, -0.115, 0), 1.38 * k, 0.06 * k, 1.86 * k, '#a3bfb9');
  for (const a of [-1, 1]) {
    g.box(...p(a * 0.73, -0.138, 0), 0.113 * k, 0.27 * k, 2.016 * k, iron);
    g.box(...p(0, -0.122, a * 0.91), 1.58 * k, 0.254 * k, 0.132 * k, plate);
  }
  for (let i = 0; i < 6; i++) {
    const q = (i - 2.5) * 0.28,
      m = rand(),
      fractured = i === 2 || i === 3;

    if (!fractured) g.box(...p(0, -0.198, q), 1.41 * k, 0.14 * k, 0.14 * k, iron, 0, -0.48);
    else {
      g.quad(
        p(-0.68, -0.178, q - 0.075),
        p(-0.66, -0.195, q + 0.064),
        p(0.28, -0.44 - m * 0.304, q + 0.25),
        p(0.137, -0.39 - m * 0.318, q),
        i === 2 ? dark : iron,
      );
      g.tri(p(0.68, -0.148, q + 0.071), p(0.68, -0.204, q - 0.061), p(0.34, -0.384, q - 0.14), edge);
    }
  }
  // Dark cut through the hanging light, and a broken blue hose.
  rope(
    g,
    [
      p(0.34, -0.14, -0.92),
      p(0.33, -0.41, -0.57),
      p(-0.16, -0.83, -0.32),
      p(-0.3, -0.92, 0.067),
      p(-0.3, -0.84, 0.34),
      p(0.09, -0.32, 0.91),
    ],
    0.033 * k,
    black,
  );
  rope(
    g,
    [p(0.14, -0.24, 0.83), p(0.21, -0.56, 0.61), p(0.39, -0.74, 0.38), p(0.28, -0.96, 0.314), p(0.31, -1.12, 0.409)],
    0.029 * k,
    copper,
    4,
  );
}
