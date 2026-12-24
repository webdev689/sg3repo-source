// The gallery's fittings and the search party's traces: wall terminals, field kits, drop lamps, the decals along the
// route, the broken shutters, the pressure banks and the ribs of the compression lock.
import type { G } from '../render/g.ts';
import { bone, brass, plate, verdigris } from './insignia.ts';
import type { P3 } from './kit.ts';
import {
  abs,
  black,
  copper,
  cos,
  dark,
  edge,
  floor,
  iron,
  min,
  mix,
  rope,
  seed,
  sin,
  steel,
  warm,
  wire,
} from './kit.ts';
import { faults, lamps } from './layout.ts';
import { splitBus } from './damage.ts';
import { skin } from './skins.ts';
import { markFloor, stamp } from './stamps.ts';

/** The wall terminal on side `s` at `z` of a `w`-wide hall. */
export function terminal(g: G, s: number, z: number, w = 4): void {
  const X = (x: number, y: number, d: number): P3 => [s * (w - x), y, z + d];
  // Protective wedge and split instrumentation panel.
  const profile: [number, number][] = [
    [0.12, 0.05],
    [0.74, 0.05],
    [0.97, 0.62],
    [1.15, 0.78],
    [1.15, 0.86],
    [0.81, 1],
    [0.54, 1.86],
    [0.14, 1.98],
  ];
  for (let i = 1; i < profile.length; i++) {
    const p = profile[i - 1]!,
      q = profile[i]!;
    for (const u of [-0.97, 0.97]) g.tri(X(0.16, 0.9, u), X(...p, u), X(...q, u), u < 0 ? plate : iron);
    g.quad(
      X(...p, -0.97),
      X(...p, 0.97),
      X(...q, 0.97),
      X(...q, -0.97),
      [null, black, dark, iron, copper, steel, black, edge][i]!,
    );
  }
  g.tile(
    skin('screen', s === -1 ? 0 : 1),
    X(0.6, 1.795, -0.85),
    X(0.6, 1.795, 0.85),
    X(0.828, 1.034, 0.85),
    X(0.828, 1.034, -0.85),
  );
  const box = (x: number, y: number, d: number, u: number, v: number, j: number, c: string) =>
    g.box(...X(x, y, d), u, v, j, c);
  box(0.91, 0.49, 0, 0.32, 0.12, 1.41, black);
  box(0.91, 0.49, 0, 0.34, 0.054, 1.32, verdigris);
  for (let i = -4; i < 5; i++) box(0.98, 0.949, 0.18 * i, 0.16, 0.055, 0.133, i === 2 ? brass : dark);
  wire(g, [X(0.78, 1.28, 0.69), X(1.08, 0.8, 0.89), X(1.2, 0.14, 1.14), X(1.15, 0.034, 1.54)], 0.031, black);
}

// Six distinct stops on the way to the pressure hall. Objects lie against the
// shoulders. The only things crossing the route are overhead or flush decals.
const kits: readonly (readonly [number, number])[] = [
  [-1, 1.33],
  [1, -6.67],
  [-1, -22.3],
  [1, -33.6],
  [-1, -44.9],
];
function fieldKit(g: G, s: number, z: number, index: number): void {
  const x = s * 3.085,
    blue = index % 2 ? '#53584c' : '#57514a';
  const direction = s * (index % 3) * 0.087;
  const P = (a: number, b: number, c: number): P3 => [
    x + a * cos(direction) + c * sin(direction),
    b,
    z - a * sin(direction) + c * cos(direction),
  ];
  const box = (a: number, b: number, c: number, w: number, h: number, d: number, color: string) =>
    g.box(...P(a, b, c), w, h, d, color, direction);
  markFloor(g, 0, x, z, 1.63, 1.74, direction, 0.017);
  box(0, 0.225, 0, 0.55, 0.42, 0.85, '#131d23');
  box(0, 0.224, 0, 0.59, 0.318, 0.76, blue);
  for (const end of [-1, 1]) {
    box(0, 0.206, end * 0.399, 0.598, 0.38, 0.072, iron);
    box(0, 0.457, end * 0.389, 0.63, 0.079, 0.13, dark);
    box(-s * 0.314, 0.34, end * 0.285, 0.052, 0.158, 0.079, '#1c2a35');
    box(-s * 0.341, 0.36, end * 0.285, 0.014, 0.091, 0.048, steel);
  }
  box(0, 0.432, 0, 0.583, 0.055, 0.74, edge);
  g.tile(stamp(4), P(0.246, 0.466, -0.29), P(0.246, 0.466, 0.29), P(-0.246, 0.466, 0.29), P(-0.246, 0.466, -0.29));
  g.tile(
    stamp(4),
    P(-s * 0.307, 0.401, -0.235 * s),
    P(-s * 0.307, 0.401, 0.235 * s),
    P(-s * 0.307, 0.047, 0.235 * s),
    P(-s * 0.307, 0.047, -0.235 * s),
  );
  // Abandoned sample tubes and unspooled lanyard.
  for (let j = 0; j < 2; j++) {
    const A = P(-s * 0.12, 0.088, 0.64 + j * 0.17),
      B = P(-s * 0.44, 0.088, 0.73 + j * 0.22);
    g.rod(A, B, 0.057, j === 0 ? '#7f5b3f' : '#2a3942', 6);
    g.rod(A, mix(A, B, 0.21), 0.068, black, 6);
    g.rod(mix(A, B, 0.69), mix(A, B, 0.79), 0.061, bone, 6);
  }
  wire(
    g,
    [
      P(-s * 0.22, 0.181, -0.42),
      P(-s * 0.39, 0.034, -0.64),
      P(-s * 0.55, 0.035, -1.04),
      P(-s * 0.84, 0.034, -0.98),
      P(-s * 0.91, 0.034, -0.78),
    ],
    0.017,
    black,
  );
  if (index === 2 || index === 4) {
    box(0, 0.665, -0.21, 0.38, 0.424, 0.19, plate);
    box(0, 0.861, -0.21, 0.413, 0.071, 0.225, black);
    box(0, 0.895, -0.21, 0.204, 0.03, 0.143, '#bf7041');
    g.rod(P(0.112, 0.89, -0.21), P(0.13, 1.27, -0.19), 0.014, black, 4);
  }
}

function dropLamp(g: G, s: number, z: number): void {
  const X = (u: number, v: number, d: number): P3 => [s * u, v, z + d];
  g.box(...X(2.05, 4.63, 0), 1.26, 0.17, 0.41, black);
  wire(g, [X(1.85, 4.64, 0), X(1.824, 4.23, 0.09), X(1.96, 3.72, 0.107), X(1.91, 3.42, 0)], 0.029, copper);
  wire(g, [X(2.29, 4.56, -0.117), X(2.408, 3.8, -0.11), X(1.91, 3.42, 0)], 0.023, black);
  g.rod(X(1.91, 3.42, 0), X(1.96, 3.11, 0), 0.093, black, 6);
  g.rod(X(1.951, 3.18, 0), X(1.965, 3.086, 0), 0.145, edge, 6);
  g.rod(X(1.969, 3.1, 0), X(2.035, 2.7, 0), 0.075, warm, 6);
  g.rod(X(2.033, 2.71, 0), X(2.044, 2.626, 0), 0.12, dark, 6);
  for (const i of [-1, 1]) g.rod(X(1.97, 3.11, i * 0.097), X(2.036, 2.663, i * 0.097), 0.014, plate, 3);
}

/** The search party's traces and the gallery's hanging fittings from `a` to `b`. */
export function runDetails(g: G, a: number, b: number, wide = false, lockers = false): void {
  const here = (z: number) => z >= a && z < b;
  for (const [k, [s, z]] of kits.entries()) if (here(z) && !(lockers && z < 0)) fieldKit(g, s, z, k);
  for (const [s, z] of lamps) if (here(z)) dropLamp(g, s, z);
  if (!wide && !lockers) for (const [s, z] of faults) if (here(z)) splitBus(g, s, z, 4);
  for (const z of [-5, -17.86, -34.91, -48.8])
    if (here(z)) for (const s of [-1, 1]) markFloor(g, 3, s * 1.09, z, 0.56, 1.43, 0, 0.016);
  const drags = [
    [-0.91, -1, 3.2, 0.11],
    [0.61, -7.2, 3.7, -0.32],
    [0.27, -10.28, 2.9, 0.28],
    [-0.56, -22.62, 3.3, 0.11],
    [0.76, -24.6, 3, 0.54],
  ] as const;
  for (const [x, z, d, angle] of drags) if (here(z)) markFloor(g, 2, x, z, 0.81, d, angle, 0.0185);
  const trails = [
    [-1.21, -27.4, 4.2, 0.44],
    [1.48, -32.39, 3.4, -0.21],
    [-1.52, -41.91, 3.27, 0.32],
  ] as const;
  for (const [x, z, d, r] of trails) if (here(z)) markFloor(g, 1, x, z, 1.74, d, r, 0.02);
  const skirts = [
    [-1, -4.82],
    [1, -23.7],
    [-1, -32.6],
    [1, -42.53],
  ] as const;
  if (!wide)
    for (const [s, z] of skirts)
      if (here(z)) {
        const p = (u: number, y: number, d: number): P3 => [s * (4 - u), y, z + d];
        g.tile(stamp(8), p(0.07, 3.31, -2.21), p(0.07, 3.31, 2.21), p(0.07, 0.39, 2.21), p(0.07, 0.39, -2.21));
      }
}

/** The broken shutter in the bulkhead at `z`, its bent blade leaning toward `s`. */
export function shutter(g: G, z: number, s: number): void {
  const skew = z === -21 ? 0.103 : z === -41 ? 0.159 : z === -7.4 ? 0.043 : 0.013;
  const lift = z === -21 ? 3.06 : z === -41 ? 3.29 : z === -7.4 ? 3.83 : 3.68;
  const bent = z === -21 || z === -41;
  const S = (x: number, y: number, d: number): P3 => [x, min(4.815, lift + y - x * s * skew), z + d];
  for (const side of [-1, 1]) {
    const c = side * 0.587;
    // Chamfered blade, layered clamping faces, and a scarred leading edge.
    for (let i = 0; i < 7; i++) {
      const x = -3.29 + i * 0.94,
        d = bent && i === 3 ? s * 0.23 : 0;
      const P = (a: number, b: number, k = 0) => S(x + a, b, c + side * k + d);
      const a = P(0.02, 1.07),
        b = P(0.09, 0.114),
        f = P(0.19, 0.005),
        j = P(0.82, 0.005),
        k = P(0.93, 0.123),
        l = P(0.92, 1.07);
      g.quad(a, l, k, b, i % 3 ? plate : iron);
      g.quad(b, k, j, f, i % 2 ? edge : steel);
      g.quad(f, j, P(0.82, 0.084, -0.63), P(0.19, 0.084, -0.63), dark);
      g.quad(b, f, P(0.19, 0.084, -0.63), P(0.09, 0.268, -0.63), iron);
      g.quad(P(0.13, 0.126, 0.014), P(0.88, 0.126, 0.014), P(0.91, 0.29, 0.014), P(0.084, 0.29, 0.014), black);
      if (i === 3)
        g.tile(stamp(9), P(0.11, 0.278, 0.029), P(0.883, 0.278, 0.029), P(0.88, 0.15, 0.029), P(0.13, 0.15, 0.029));
      if (bent && i === 3) {
        for (let m = 0; m < 6; m++) {
          const u = 0.16 + 0.126 * m;
          g.tri(
            P(u, 0.148, 0.036),
            P(u + 0.126, 0.146, 0.038),
            P(u + 0.29, -0.2 - 0.1 * sin(m * 3), 0.17),
            m % 2 ? iron : steel,
          );
        }
      }
      for (const m of [0.19, 0.76])
        g.quad(
          P(m - 0.026, 0.32, 0.016),
          P(m + 0.026, 0.32, 0.016),
          P(m + 0.026, 1.04, 0.016),
          P(m - 0.026, 1.04, 0.016),
          dark,
        );
      g.quad(
        P(0.19, 0.3, 0.025),
        P(0.76, 0.3, 0.025),
        P(0.76, 0.334, 0.025),
        P(0.19, 0.334, 0.025),
        i === 3 ? warm : brass,
      );
    }
    for (const sign of [-1, 1]) {
      const p = (u: number, y: number, k = 0): P3 => [sign * (3.307 - u), y, z + c + side * k];
      const q: [number, number][] = [
        [0, 0.28],
        [0.32, 0.46],
        [0.43, 0.77],
        [0.43, 2.34],
        [0.29, 2.7],
        [0, 2.87],
      ];
      for (let j = 1; j < 6; j++) {
        const a = q[j - 1]!,
          b = q[j]!;
        g.quad(p(...a), p(...b), p(...b, -0.366), p(...a, -0.366), j % 2 ? dark : edge);
        g.tri(p(0, 1.53), p(...a), p(...b), j < 4 ? iron : plate);
      }
      g.quad(p(0.35, 0.85, 0.012), p(0.06, 0.62, 0.012), p(0.06, 2.59, 0.012), p(0.35, 2.31, 0.012), dark);
      g.rod(p(0.17, 0.71, 0.04), p(0.17, 2.48, 0.04), 0.065, black, 6);
      g.rod(p(0.17, 1.11, 0.044), p(0.17, 1.58, 0.044), 0.071, copper, 5);
      g.rod(p(0.17, 1.65, 0.045), p(0.17, 2.38, 0.045), 0.069, z === -51.54 ? warm : verdigris, 5);
      for (let k = 0; k < 3; k++)
        g.box(...p(0.23, 1.058 + k * 0.173, 0.102), 0.146, 0.055, 0.038, k === 0 ? warm : brass);
    }
  }
  if (bent) {
    const X = (a: number, b: number, c: number) => S(s * (0.378 + a), b, c);
    for (let i = 0; i < 4; i++) {
      const pts: P3[] = [];
      for (let j = 0; j < 7; j++) {
        const a = j / 6;
        pts.push(
          X(
            2.34 * a - 0.59,
            0.097 - i * 0.048 + 1.01 * a - 4 * a * (1 - a) * (0.782 + i * 0.082),
            -0.064 + i * 0.173 + a * 0.13,
          ),
        );
      }
      rope(g, pts, i === 1 ? 0.061 : 0.025, i % 2 ? dark : copper, 5);
    }
  }
}

/** The pressure bank on side `s` at `z`: two or three cylinders with their lit level gauges. */
export function canisters(g: G, s: number, z: number): void {
  const p = (x: number, y: number, d: number): P3 => [s * (3.919 - x), y, z + d];
  const num = z < -30 ? 3 : 2;
  for (let i = 0; i < num; i++) {
    const d = (i - (num - 1) / 2) * 0.509,
      tone = z < -23 ? copper : '#476879';
    const r = seed(321 + floor(abs(z) * 337) + i);
    const broken = r() < 0.36,
      lean = broken ? 0.09 * s : 0;
    const h = 2.46 + r() * 0.45;
    const arm = (v: number, k = 0) => p(0.311 + (h - v) * lean, v, d + (broken ? (h - v) * 0.036 : 0) + k);
    g.rod(arm(0.414), arm(h), 0.235, black, 6);
    g.rod(arm(0.541), arm(h - 0.112), 0.253, tone, 6);
    g.rod(arm(h), arm(h + 0.268), 0.147, iron, 6);
    g.rod(arm(h + 0.245), arm(3.64), 0.096, copper, 6);
    for (const v of [0.57, 1.02, h - 0.28]) g.rod(arm(v), arm(v + 0.094), 0.271, v === 1.02 ? brass : dark, 6);
    const led = (v: number, dx = 0) => {
      const q = arm(v, dx);
      q[0] -= 0.255 * s;
      return q;
    };
    g.quad(led(1.23, -0.049), led(1.23, 0.049), led(h - 0.41, 0.049), led(h - 0.41, -0.049), black);
    for (let j = 0; j < 7; j++) {
      const a = 1.34 + j * 0.097;
      if (a > h - 0.48) continue;
      const b = led(a, -0.032);
      b[0] -= 0.009 * s;
      const u = b.slice() as P3;
      u[2] += 0.061;
      const c = b.slice() as P3;
      c[1] += 0.042;
      const e = u.slice() as P3;
      e[1] += 0.042;
      g.quad(b, u, e, c, broken || j > 3 ? plate : j === 3 ? bone : verdigris);
    }
  }
  for (let i = 0; i < 2; i++) g.box(...p(0.215, 0.483 + i * 2.548, 0), 0.48, 0.236, num * 0.528 + 0.128, iron);
  markFloor(g, 0, s * 3.37, z, 1.14, 2.17, 0.12, 0.022);
}

// Distinct approach to the inner lock. Armored jaw at the head, then a
// run of closely spaced flange ribs and relieved cross-braces.
/** The six close-set ribs of the compression lock before the nave. */
export function compression(g: G): void {
  for (let i = 0; i < 6; i++) {
    const z = -43.34 - 1.158 * i;
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, d: number): P3 => [s * x, y, z + d];
      const a = p(3.57, 2.78, 0),
        b = p(2.37, 4.01, 0),
        c = p(1.13, 4.46, 0);
      const A = p(3.45, 2.72, 0.22),
        B = p(2.23, 3.93, 0.22),
        C = p(1.01, 4.37, 0.22);
      g.quad(a, b, B, A, steel);
      g.quad(b, c, C, B, iron);
      g.quad(A, B, p(2.59, 4.38, 0.22), p(3.81, 3.05, 0.22), dark);
      g.rod(A, p(2.58, 3.61, 0.22), 0.066, i % 3 === 1 ? warm : brass, 4);
      g.rod(p(1.8, 4.42, -0.58), p(1.8, 4.42, 0.58), 0.11, black, 6);
    }
  }
  for (const z of [-44.1, -47.52, -49.9])
    for (const s of [-1, 1]) {
      markFloor(g, 9, s * 2.243, z, 0.148, 2.01, 0, 0.0176);
    }
}
