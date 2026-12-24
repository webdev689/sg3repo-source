// What the wind carries, drawn each frame from the clock: the plumes and low dust, the cinders across the route, the
// high-altitude exchange, the corona at the rupture and the ring the fighter kicks up.
import type { G } from '../render/g.ts';
import { height } from './ground.ts';
import { abs, cos, hypot, lerpPoint, PI, sin, sm, type V } from './kit.ts';
import { wisp } from './paint.ts';

/** What burns at (x, surface, z): smoke `h` metres high that shears to the east with altitude, over its fire. */
export function plume(g: G, x: number, surface: number, z: number, h: number, t: number): void {
  for (let i = 0; i < 17; i++) {
    const u = ((t * 2.26) / h + i / 17) % 1,
      r = (0.91 + 2.74 * u) * sm((1 - u) * 3.1) * h * 0.133;
    if (r < 0.14) continue;
    const a = x + u * u * h * 0.38 + sin(8 * u + t * 1.5) * r * 0.11,
      c = z + u * h * 0.087 + cos(i * 7.3) * r * 0.17;
    g.sprite(wisp(u < 0.42 ? 4 : u < 0.71 ? 1 : 2), a, surface + (u - 0.041) * h - r * 0.54, c, r * 1.17, r * 1.09);
  }
  if (h > 7) {
    const flare = cos(9 * t + x) * 0.27;
    g.glow(x, surface + h * 0.073, z, h * 0.39, '#ff7435', 1.63 + flare);
    g.glow(x + h * 0.08, surface + h * 0.04, z + h * 0.041, h * 0.16, '#ffb05c', 1.14 - flare);
  }
}

/** The plumes, low dust and cinders at clock `t`, seconds, kept off the camera. */
export function drift(g: G, t: number): void {
  // A pair of burning positions beyond the aqueduct and a low-burning
  // wreck behind the spine.
  for (const [x, y, z, h] of [
    [20, 1, -198, 28],
    [-52, 1, -186, 26],
    [86, 3, -205, 42],
    [-111, 8, -275, 66],
    [-168, 7, -218, 43],
    [142, 9, -230, 61],
    [102, 9, -337, 71],
    [136, 2, -104, 38],
    [-132, 1, -57, 45],
    [-6, 17, -27, 25],
    [15, 11, -43, 9],
    [4, 20, 6, 21],
    [-7, 1, -172, 5],
  ] as const)
    plume(g, x, Math.max(y, height(x, z)), z, h, t);
  for (let i = 0; i < 23; i++) {
    const u = (i * 0.4711 + t * 0.143) % 1,
      x = ((i % 6) - 3) * 13 + u * 27,
      z = -169 + ((i * 11.23) % 87);
    if ((z > -122 && abs(x) < 16) || hypot(g.cam.x - x, g.cam.z - z) < 8) continue;
    // The verge has a separate wheel wake. Ease out the large ambient
    // sheet before it can cross an entire windscreen at close range.
    const veil = sm(Math.max(abs(x) - 14, abs(z + 148) - 3) / 5);
    if (veil === 0) continue;
    const y = height(x, z) + 0.13 + 0.36 * sin(i + t * 0.81);
    g.sprite(wisp(0), x, y, z, veil * (2 + 4 * sin(PI * u)), veil * (0.15 + sin(PI * u) * 1.5));
  }
  // Wind carries cinders across both parts of the route. Keep the centre
  // of the reticle clear, with a sparse warm glint along the hull.
  for (let i = 0; i < 166; i++) {
    const a = (t * 0.075 + i * 0.47161) % 1,
      z = -124 + ((i * 17.63) % 39);
    const x = -30 + ((i * 6.34 + t * 1.58) % 60),
      y = height(x, z) + 11 * (1 - a) + sin(12 * a + i) * 0.39;
    if (x * x + (z + 102) ** 2 < 4 || hypot(g.cam.x - x, g.cam.z - z) < 1.35) continue;
    const r = 0.016 + 0.024 * sin(a * PI),
      v = r * cos(i + a * 26);
    g.tri(
      [x, y, z],
      [x + r, y + v, z + r],
      [x + 2.23 * r, y + v - r, z],
      i % 9 === 0 ? '#ffb566' : i % 3 === 1 ? '#383336' : '#beab90',
    );
  }
}

// Ash trails, intermittent high-altitude exchange and a staggered ring
// kicked up by the fighter. All samples can seek backwards with the film.
/** The ash trails, the exchange overhead, the corona at the rupture, and the fighter's ring at `strafe`, seconds.
 * `steady` holds the guns' light still in place of its ten-a-second flicker. */
export function gust(g: G, t: number, strafe: number, steady = false): void {
  for (let j = 0; j < 4; j++) {
    const phase = (t * 0.29 + j * 0.28) % 1;
    const x = -106 + 72.4 * j,
      y = height(x, -207);
    const a: V = [x, y + 0.41, -207],
      b: V = [x - 32 + 18 * sin(j * 3.5), 117 + sin(3 * j) * 19, -306];
    if (phase < 0.54) {
      const p = lerpPoint(a, b, phase * 1.73),
        q = lerpPoint(a, b, phase * 1.73 + 0.054);
      g.tri([p[0] - 0.035, p[1], p[2]], [p[0] + 0.035, p[1], p[2]], q, j % 2 ? '#ffc180' : '#adddd1');
      g.glow(...q, 1.76, '#fdd0a5', 0.75);
      if (phase < 0.053) g.glow(...a, 5.12, '#ffc062', 1.2);
    } else if (phase < 0.61) g.glow(...b, 3.4, '#f99154', 1.33);
  }
  // Angle cut of the side collar catches corona at the rupture.
  for (let j = 0; j < 3; j++) {
    const x = 12.6 + j * 0.51,
      z = -44.65 + j * 0.67,
      y = 10.78 - 0.42 * j;
    const k = (t * 1.83 + 4.7 * j) % 1;
    if (k < 0.25) {
      let a: V = [x, y, z];
      const color = '#b5e6ef';
      for (let i = 1; i < 7; i++) {
        const b: V = [
          x - 0.29 * i + 0.16 * cos(i * 3 + j + t * 44),
          y - 0.25 * i + 0.25 * sin(i + j * 4 + t * 13),
          z + 0.26 * cos(t * 23 + i * 12),
        ];
        g.tri([a[0], a[1] - 0.022, a[2]], [a[0] + 0.03, a[1] + 0.033, a[2]], b, color);
        if (i % 3 === 0) g.glow(...b, 1.12, color, 0.78);
        a = b;
      }
    }
  }
  if (strafe >= 3.42 && strafe < 5.53) {
    const dx = 11 - 2.32 * strafe,
      z = -101 + (strafe - 4.75) * 30;
    const f = sm((strafe - 3.42) * 2) * sm((5.53 - strafe) * 2);
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4,
        w = 3.8 + sin(i * 5.4) + sin(i + strafe) * 1.15;
      const x = dx + w * cos(a),
        v = z - 2.71 + 4.3 * sin(a);
      if (v < -121 || v > -88 || hypot(x, v + 101) < 3.05) continue;
      g.sprite(wisp(0), x, 0.09 + 0.07 * sin(i * 4), v, 2.71 * f, 1.2 * f);
      const h = 0.17 + 0.68 * abs(sin(i + strafe * 8));
      g.tri([x, h, v], [x + 0.07, h + 0.04, v], [x + 0.1, h - 0.14, v - 0.41], '#322928');
    }
  }
  if (strafe >= 1.5 && strafe <= 4.54) {
    const z = -101 + (strafe - 4.75) * 30;
    const x = 11 - 2.32 * strafe;
    for (const s of [-1, 1]) {
      const j = (strafe * 10.4 + s * 0.25) % 1;
      g.glow(x + s * 1.73, 6.23, z, 4.78, '#ff8e5b', 0.43 * (steady ? 0.5 : 1 - j));
    }
  }
}
