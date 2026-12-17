// The nave's set pieces: the broken crown of ribs over the boss space, the two pressure dials on the end wall, the
// service walks and the calendar inlaid in the floor.
import type { G } from '../render/g.ts';
import { abyss, bone, brass, plate, verdigris } from './insignia.ts';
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
  iron,
  min,
  mix,
  rope,
  seed,
  sin,
  steel,
  warm,
} from './kit.ts';
import { spike } from './crystal.ts';
import { markFloor, stamp } from './stamps.ts';

// Truncated ribs embrace a collapsed feed drum suspended in the chamber.
// Damaged lamellae and warping hang above every target and camera line.
/** The broken crown of ribs over the boss space, its clamps, sinews and the dais's calendar scales. */
export function crown(g: G): void {
  const rand = seed(98651);
  const C: P3 = [0, 8.31, -67.01],
    X = (a: number, r: number, h: number): P3 => [r * cos(a), C[1] + h, -67.01 + r * sin(a)];
  for (let j = 0; j < 32; j++) {
    const q = (j * TAU) / 32,
      k = q + TAU / 32;
    if ([5, 6, 7, 13, 14, 25, 28].includes(j)) continue;
    const p = (a: number, r: number, h: number) => X(a, r, h + 0.53 * cos(a + 0.51));
    const reach = 0.63 + rand() * 0.32;
    g.quad(p(q, 4.6, 0.16), p(k, 4.6, 0.16), p(k, 4.6, -0.5), p(q, 4.6, -0.5), j % 2 ? iron : plate);
    g.quad(p(q, 4.6, -0.5), p(k, 4.6, -0.5), p(k, 3.4, -0.71), p(q, 3.4, -0.71), j % 2 ? dark : abyss);
    g.quad(p(q, 3.4, -0.71), p(k, 3.4, -0.71), p(k, 3.22, -0.85), p(q, 3.22, -0.85), j % 3 ? brass : copper);
    g.quad(p(q, 3.22, -0.85), p(k, 3.22, -0.85), p(k, 3.21, 0.08), p(q, 3.21, 0.08), iron);
    g.quad(
      p(q + 0.025, 3.5, -0.709),
      p(k - 0.025, 3.5, -0.709),
      p(k - 0.025, 3.7, -0.683),
      p(q + 0.025, 3.7, -0.683),
      j % 5 ? verdigris : dark,
    );
    const A = p(q, 4.02, 0.05),
      B = p(q, 4.34, -reach),
      D = p(q, 4.17, -1.13);
    g.rod(A, B, 0.13, plate, 5);
    g.rod(B, D, 0.099, j % 3 ? brass : edge, 5);
    if (j % 3 === 0) g.rod(D, p(q, 4.08, -1.38), 0.075, warm, 5);
    if (j % 4 === 0) g.rod(A, X(q, 5.8, 1.53), 0.13, dark, 6);
  }
  for (let j = 0; j < 5; j++) {
    const P: P3[] = [];
    for (let k = 0; k <= 9; k++) {
      const t = k / 9;
      P.push(X(1.7 + t * 0.87 + 0.046 * j, 4.03 + 0.17 * j, -0.36 - (0.6 + j * 0.21) * 4 * t * (1 - t)));
    }
    rope(g, P, 0.078, j % 2 ? copper : black, 5);
  }
  for (const s of [-1, 1]) {
    // Suspended clamps at the shoulders. A fractured upper ring leads the
    // eye toward the gate and reads even where the enemy obscures its seal.
    const clamps = [
      [-62, 6],
      [-71.5, 6.85],
      [-76.8, 5.94],
    ] as const;
    for (const [z, x] of clamps) {
      const P = (u: number, v: number, d: number): P3 => [s * (x + u), v, z + d];
      g.rod(P(0.14, 8.71, 0), P(1.45, 5, -0.19), 0.148, dark, 6);
      g.rod(P(0.11, 8.56, 0), P(-1.09, 6.36, 0.2), 0.195, iron, 6);
      g.rod(P(-1.09, 6.36, 0.2), P(-1.57, 5.99, 0.15), 0.218, copper, 6);
      const tilt = s * (rand() * 0.28 - 0.14),
        cut = rand() * 1.27 + 0.15;
      g.rod(P(-1.49, 6, 0), P(0.31, 6, 0), 0.097, brass, 6);
      const v = (z === -76.8 ? 1.32 : 2.29) + cut;
      g.tile(
        stamp(s < 0 ? 6 : 5),
        P(-1.36, 5.98, 0.02),
        P(0.14, 5.98, 0.02),
        P(0.17 + tilt, v, 0.28),
        P(-1.41 + tilt, v - 0.2, 0.14),
      );
      const A = P(0.8, 6.66, -0.1),
        B = P(1.21, 3.69, 0.17),
        D = P(1.54, 2.85, 0.09);
      rope(g, [A, B, D], 0.119, edge, 6);
      for (let i = -1; i < 2; i++) {
        const u = i * 0.26;
        const f = P(1.26 + u, 5.53 - i * 0.36, 0.09);
        g.rod(P(1.21 + u, 7.2, -0.07), f, 0.127, black, 6);
        g.rod(f, P(1.28 + u, 4.49 - i * 0.36, 0.07), 0.094, i ? warm : cold, 6);
        g.rod(P(1.28 + u, 4.49 - i * 0.36, 0.07), P(1.29 + u, 4.27 - i * 0.36, 0.07), 0.127, brass, 6);
      }
    }
  }
  for (let i = 0; i < 27; i++) {
    const a = i * 0.43,
      p: P3 = [cos(a) * 5.91, 3.29 + sin(a) * 5.91, -79.13],
      q: P3 = [cos(a) * 5.69, 3.29 + sin(a) * 5.69, -78.86];
    if (p[1] < 0.28) continue;
    g.rod(p, q, 0.17, black, 6);
    g.rod(q, mix(q, [q[0], q[1], -78.73], 0.41), 0.091, brass, 6);
  }
  for (let j = 0; j < 4; j++) {
    const P: P3[] = [];
    for (let i = 0; i <= 11; i++) {
      const a = i / 11;
      P.push([
        -7.8 + 15.6 * a,
        7.53 + 0.19 * j - (1.26 + 0.13 * j) * 4 * a * (1 - a),
        -73 + j * 0.31 + 0.61 * sin(a * PI + 0.8 * j),
      ]);
    }
    rope(g, P, 0.148 - 0.016 * j, j % 2 ? '#44202b' : '#7c263b', 6, 0.7);
    for (const i of [3, 8]) spike(g, ...P[i]!, -1.32 * rand(), 0.17, 0.48 * rand(), rand() * 0.41, rand);
  }
  // Raised calendar scales on the dais. These stay pale enough to separate
  // the crimson weak points from the brass chamber floor.
  for (let j = 0; j < 3; j++) {
    const r = 6.02 - 1.79 * j;
    for (let k = 0; k < 48; k++) {
      const a = (k * TAU) / 48,
        t = a + (k % 4 ? 0.012 : 0.041);
      const p = (a: number, r: number): P3 => [cos(a) * r, 0.047, -68 + sin(a) * r];
      const u = r + 0.04,
        v = r + (k % 4 ? 0.21 : 0.404);
      g.quad(p(a, u), p(a, v), p(t, v), p(t, u), k % 4 ? plate : brass);
    }
  }
  markFloor(g, 1, 4.08, -64.4, 1.81, 2.52, 0.81, 0.053);
  markFloor(g, 0, -3.76, -70.21, 3.24, 4.12, 0.13, 0.054);
}

// A pair of tall dials on the pressure wall. Their casing uses actual
// recesses, with narrow brass slots arranged around undamaged sections.
function escapement(g: G, x: number, y: number, z: number, r: number, side: number): void {
  const p = (u: number, v: number, k = 0): P3 => [x + u * r, y + v * r, z + side * k];
  const q = (a: number, h: number, k = 0) => p(cos(a) * h, sin(a) * h, k);
  g.rod(p(0, 0), p(0, 0, 0.207), r, black, 20);
  for (let j = 0; j < 20; j++) {
    const a = (j * TAU) / 20,
      b = a + TAU / 20;
    g.quad(
      q(a, 0.95, 0.216),
      q(b, 0.95, 0.216),
      q(b, 0.79, 0.265),
      q(a, 0.79, 0.265),
      [copper, iron, plate, plate][j % 4]!,
    );
    g.quad(q(a, 0.79, 0.265), q(b, 0.79, 0.265), q(b, 0.74, 0.276), q(a, 0.74, 0.276), brass);
    g.quad(
      q(a, 0.71, 0.235),
      q(a + 0.056, 0.71, 0.235),
      q(a + 0.056, 0.59, 0.235),
      q(a, 0.59, 0.235),
      j % 4 ? steel : warm,
    );
  }
  g.tile(stamp(10), p(-0.535, 0.535, 0.243), p(0.535, 0.535, 0.243), p(0.535, -0.535, 0.243), p(-0.535, -0.535, 0.243));
  // Needle has a physical counterweight and a hinge cap.
  const a = x < 0 ? 0.76 : 2.294;
  g.rod(q(a, -0.245, 0.296), q(a, 0.464, 0.296), r * 0.013, bone, 4);
  g.rod(p(0, 0, 0.277), p(0, 0, 0.37), r * 0.082, brass, 6);
}

/** The nave's end-wall dials, its upper service walks, the broken halo's fracture tiles and the floor's markers. */
export function naveDetail(g: G): void {
  // Flanking brass pressure meters and a radial field of fracture tiles
  // around the broken halo. The portal remains entirely unobstructed.
  for (const s of [-1, 1]) {
    escapement(g, s * 4.16, 3.56, -79.81, 1.08, 1);
    const x = s * 4.16;
    for (let i = -1; i < 2; i++)
      g.rod([x + i * 0.255, 0.093, -79.34], [x + i * 0.255, 2.71, -79.34], 0.097, i ? iron : brass, 6);
    for (let k = 0; k < 3; k++) {
      const z = -59.86 - 6 * k;
      const p = (dx: number, y: number, d: number): P3 => [s * (7.02 + dx), y, z + d];
      // Real upper-level service walk with open rail, cable supports and
      // pierced beam. Located well above the reach of the player.
      g.box(...p(0.79, 4.28, 0), 1.43, 0.25, 5.96, abyss);
      g.box(...p(0.01, 4.25, 0), 0.27, 0.48, 5.963, iron);
      g.box(...p(-0.14, 4.21, 0), 0.054, 0.077, 5.91, brass);
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) * 1.19;
        g.quad(
          p(-0.15, 4.09, u - 0.47),
          p(-0.15, 4.09, u + 0.48),
          p(-0.15, 4.37, u + 0.37),
          p(-0.15, 4.37, u - 0.4),
          dark,
        );
        g.box(...p(-0.168, 4.28, u), 0.041, 0.037, 0.524, i === 1 ? warm : verdigris);
        g.rod(p(0.073, 4.44, u), p(0.073, 5.23, u), 0.04, steel, 4);
      }
      g.rod(p(0.064, 5.21, -2.99), p(0.064, 5.21, 2.99), 0.062, copper, 5);
      g.rod(p(0.069, 4.79, -2.99), p(0.069, 4.79, 2.99), 0.044, iron, 4);
      for (const d of [-2.24, 2.24]) g.rod(p(0.14, 4.14, d), p(1.29, 2.68, d), 0.154, dark, 6);
    }
  }
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) * PI) / 32;
    const p = (d: number, r: number, h: number): P3 => [cos(a + d) * r, 3.29 + sin(a + d) * r, -79.29 + h];
    const s = i % 5 === 3 ? min(0.513, 0.304 + abs(cos(a))) : 0.173;
    g.quad(
      p(-0.026, 6.29, 0.09),
      p(0.026, 6.29, 0.09),
      p(0.009, 6.29 + s, 0.005),
      p(-0.009, 6.29 + s, 0.005),
      i % 5 === 3 ? bone : brass,
    );
  }
  // Eleven inlaid markers on the broken calendar, recessed within the floor drum.
  for (let j = 0; j < 11; j++) {
    const a = (TAU * j) / 11;
    const p = (d: number, r: number, y: number): P3 => [cos(a + d) * r, y, -68 + sin(a + d) * r];
    g.quad(p(-0.072, 4.627, 0.049), p(0.072, 4.627, 0.049), p(0.042, 5.372, 0.049), p(-0.042, 5.372, 0.049), dark);
    g.quad(
      p(-0.045, 4.638, 0.051),
      p(0.045, 4.638, 0.051),
      p(0.013, 5.204, 0.051),
      p(-0.013, 5.204, 0.051),
      j === 3 || j === 7 ? brass : iron,
    );
  }
}
