// What moves in the wreck, drawn fresh each frame from the seconds clock: vapour from the vents, their swinging power
// leads, the scan lines on the surviving displays, embers from the live splits, and the sparks and arcs of the torn
// conductors.
import type { G, Point } from '../render/g.ts';
import type { P3 } from './kit.ts';
import { abs, copper, cos, dark, floor, max, rope, seed, sin } from './kit.ts';
import { beams, growth, inHangar } from './layout.ts';

/** The spark and arc of conductor `k` at `e`, at `t` seconds. */
export function spark(g: G, e: Point, t: number, k: number): void {
  const [x, y, z] = e;
  const p = (t + k * 0.43) % (2.47 + 0.29 * (k % 3));
  if (p > 0.85) return;
  archFlash(g, x, y, z, t, k);
  const rand = seed(32486 + floor(t + k * 0.43 - p));
  if (p < 0.21) {
    const v = 0.62 + 0.38 * sin(94 * p);
    g.glow(x, y - 0.08, z, 0.98, '#80dbfa', v * 0.7);
    g.glow(x, y - 0.08, z, 0.29, '#ebf6ff', v);
  }
  for (let i = 0; i < 19; i++) {
    const vx = (rand() - 0.5) * 3.16,
      vz = (rand() - 0.5) * 2.39,
      vy = 0.32 + rand() * 2.33,
      d = p - 0.157 * rand();
    // Consume the same random values even while a spark is dormant.
    // Without this, the last sparks jump to different paths on release.
    const life = 0.34 + 0.41 * rand();
    if (d < 0 || d > life) continue;
    const at = (a: number): P3 => [x + a * vx, max(0.09, y - 0.08 + vy * a - 8.1 * a * a), z + a * vz];
    const q = at(d);
    if (q[1] <= 0.1) continue;
    g.rod(q, at(d + 0.028), 0.016 * (1 - 0.54 * d), i % 4 ? '#ffd58a' : '#b4eaf5', 3);
  }
}

function archFlash(g: G, x: number, y: number, z: number, t: number, ix: number): void {
  const phase = (t + ix * 0.43) % (2.47 + 0.29 * (ix % 3));
  if (phase > 0.163) return;
  const f = seed(32787 + ix * 111 + floor(phase * 18));
  const reverse = x < 0 ? -1 : 1;
  const k = phase / 0.163;
  const p: P3 = [x, y - 0.08, z];
  let a = p;
  for (let i = 1; i < 7; i++) {
    const q: P3 = [
      x + reverse * 0.038 * i + 0.141 * (f() - 0.5),
      y - 0.08 - 0.063 * i - (i < 6 ? 0.12 * f() : 0),
      z + 0.047 * i + 0.11 * (f() - 0.5),
    ];
    g.rod(a, q, 0.011 + 0.009 * (1 - k), '#abecff', 3);
    a = q;
  }
  g.glow(a[0], a[1], a[2], 0.34, '#92d8ed', 0.54 * (1 - k));
  g.glow(x + 0.1, y - 0.25, z + 0.08, 0.8, '#8bcde8', 0.34);
}

/** The vents' vapour and leads, the displays' scan lines and the splits' embers near the camera, at `t` seconds. */
export function realTime(g: G, t: number): void {
  const near = (z: number, r: number) => abs(z - g.cam.z) < r;
  for (const [s, z, x, y] of beams)
    if (near(z, 20)) {
      const k = y > 5 ? 1.64 : 1,
        jet = 0.62 + 0.36 * cos(t * 1.19 + z);
      g.glow(s * x, y - 0.318, z, 2.33 * k, '#83c5d2', 0.225);
      // Jet under a torn grille. Turbulent lateral motion grows with the
      // distance from the vent, with a dark gap before the next puff.
      for (let i = 0; i < 9; i++) {
        const u = (t * 0.51 + 100 + i / 9 + z * 0.13) % 1,
          h = 1.02 * u + u * u * 0.92;
        const p = x - 0.235 * k - h * k * 0.78 + 0.14 * sin(u * 5.23 + z + t * 1.11);
        g.glow(
          s * p,
          y - 0.27 - h * k,
          z + 0.22 * sin(i + t * 1.13),
          0.45 + 1.74 * k * u,
          '#7e9ca5',
          (0.107 + 0.031 * jet) * (1 - u),
        );
      }
      // Flexible power lead, same release point as the static copper tip.
      const p = (a: number, b: number, d: number): P3 => [s * (x + a * k), y + b * k, z + d * k];
      const a = sin(z + 0.91 * t),
        b = sin(t * 1.83 + z * 0.89);
      const A = p(0.31, -1.12, 0.409),
        B = p(0.32 + 0.14 * a, -1.48, 0.408 + 0.091 * b),
        C = p(0.36 + 0.27 * a, -1.81 + 0.051 * a * a, 0.49 + 0.19 * b);
      rope(g, [A, B, C], 0.021 * k, dark, 5, 0.59);
      g.rod(C, [C[0], C[1] - 0.071, C[2]], 0.012, copper, 4);
    }
  // A rolling power fault travels across the surviving display face.
  const displays = [
    [1, -2, 4],
    [-1, -6.33, 4],
    [-1, -24, 30],
    [1, -24, 30],
    [-1, -40, 30],
    [1, -40, 30],
    [-1, -49.7, 4],
  ] as const;
  for (const [s, z, w] of displays)
    if (near(z, 11) && abs(g.cam.x - s * w) < 13) {
      const phase = (t * 0.387 - z * 1.42 + 10) % 1;
      if (phase < 0.63) {
        const h = phase / 0.63,
          d = 0.611 + h * 0.23,
          y = 1.795 - 0.761 * h;
        const x = s * (w - d);
        g.rod([x, y, z - 0.806], [x, y, z + 0.53 + 0.226 * sin(t * 4 + z)], 0.006, '#8dcacc', 3);
        g.glow(x - s * 0.068, y, z, 1.12, '#53a5b3', 0.17 + 0.064 * sin(t * 11 + z));
      }
    }
  // A localized pocket of embers drops out of a live arterial split.
  for (const [s, z, upper] of growth)
    if (near(z, 9) && !upper) {
      const w = inHangar(z) ? 30 : z < -52 ? 9 : 4;
      if (abs(g.cam.x - s * w) > 14) continue;
      const r = seed(floor(-z * 3613));
      for (let j = 0; j < 9; j++) {
        const u = (r() + t * 0.263) % 1;
        const x = s * (w - 1.13 - r() * 1.08) + 0.157 * sin(t + z + j * 7),
          y = 0.16 + u * (0.82 + r() * 1.1),
          d = z - 1.37 + r() * 2.77;
        const h = 0.009 + 0.012 * (1 - u);
        g.tri([x + h, y - h, d], [x - h, y, d - 0.006], [x, y + h * 2, d], j % 3 ? '#d96552' : '#f6a979');
        if (j % 3 === 0) g.glow(x, y, d, 0.264, '#fc5646', 0.43 * 4 * u * (1 - u));
      }
    }
}
