// The war around the wreck, drawn each frame from the clock: the Panther convoy, the ships and search escorts, the
// infantry's firefight across the aqueduct, the ground bursts and the cinders and sparks at the hull.
import type { G } from '../render/g.ts';
import { height } from './ground.ts';
import { atan2, cos, lerpPoint, max, min, panthers, PI, round, sin, sm, tau, type V } from './kit.ts';
import { wisp } from './paint.ts';
import { squad } from './scars.ts';

function convoy(g: G, t: number, i: number): void {
  const x = t * 9.6 - 35 - i * 14;
  const u = ((((x + 93) % 186) + 186) % 186) - 93,
    z = -130.7 + i * 2.47;
  // heading +X, so the camera-side doors are the starboard doors.
  const h = atan2(g.cam.z - z, g.cam.x - u),
    j = ((round((h * 24) / tau) % 24) + 24) % 24;
  if (panthers[j]) {
    g.sprite(panthers[j], u, -0.259 + 0.033 * sin(t * 22 + i), z, 6, 4);
    g.quad(
      [u - 2.28, 0.056, z - 1.23],
      [u + 2.12, 0.056, z - 1.12],
      [u + 1.89, 0.056, z + 1.33],
      [u - 2.31, 0.056, z + 1.23],
      '#181d22',
    );
  }
  for (const d of [-1, 1]) {
    g.glow(u + 2.34, 1.05, z + d * 0.89, 1.16, '#ffbb73', 0.62);
    g.glow(u - 2.43, 1.08, z + d * 0.77, 0.51, '#da322a', 0.89);
    for (let j = 0; j < 8; j++) {
      const q = (t * 1.6 + j * 0.125 + 0.23 * d + 1) % 1;
      g.sprite(
        wisp(2),
        u - 1.37 - q * 7,
        0.07 + q * 0.23,
        z + d * (0.85 + 0.31 * q),
        (0.92 + 2 * q) * sm((1 - q) * 2),
        (0.55 + 0.95 * q) * sm((1 - q) * 2),
      );
    }
    for (let j = 0; j < 10; j++) {
      const q = (t * 1.4 + 0.2867 * j + d * 0.3 + 3) % 1;
      const a = u - 1 - q * 6.45,
        b = 0.15 + q * (0.51 + 0.51 * sin(j * 3.9 + d + t)),
        c = z + d * (1 + q * sin(t + j));
      g.glow(a, b, c, 0.9 + q * 0.7, '#d3a564', 0.21 * (1 - q));
    }
  }
}
function ships(g: G, t: number): void {
  for (let i = 0; i < 5; i++) {
    const x = ((t * (i % 2 ? 4.5 : 2.9) + i * 53 + 44) % 245) - 120,
      y = 22 + i * 5 + sin(t * 0.32 + i * 4),
      z = -185 + 9 * cos(i * 9);
    if (i === 3 || i === 4) {
      escort(g, t, x, y, z, i === 3 ? 1.03 : 0.82, i);
    } else {
      for (const d of [-1, 1]) {
        g.quad(
          [x + 6, y, z],
          [x - 4, y + d * 1.5, z + 6 * d],
          [x - 6, y + d * 1.2, z + 5 * d],
          [x - 4, y, z],
          '#172832',
        );
        g.rod([x - 5, y + d * 0.8, z + d * 1.41], [x + 3, y + d * 0.62, z + d * 0.11], 0.77, '#182331', 5);
        g.rod([x - 5, y + d * 0.8, z + d * 1.41], [x - 6, y + d * 2.47, z + d * 2.44], 0.46, '#374752', 4);
        g.glow(x - 4, y, z, 3, '#fbcb96', 1.3);
        g.rod([x - 4, y, z], [x - 23, y + 1.6, z + 1], 0.16, '#ffd6ad', 3);
      }
    }
  }
}
// These search escorts are low-detail silhouettes, banked into sun. A
// ventral sensor and two engine clusters keep the leading edge distinct.
function escort(g: G, t: number, x: number, y: number, z: number, k: number, i: number): void {
  const bank = 0.17 + 0.09 * sin(t * 0.27 + i);
  const pc = (a: number, b: number, c: number): V => [x + k * a, y + k * (b + c * bank), z + k * (c - b * bank)];
  const shadow = '#16232e',
    shell = '#30404a',
    titanium = '#596369',
    running = '#d99768';
  let prev: V[] | undefined;
  const segments = [
    [-15, 2.11, 1.93],
    [-10, 3.18, 2.51],
    [-3, 2.64, 2.25],
    [9, 2.41, 1.92],
    [14, 1.45, 1.24],
    [16, 1, 0.63],
  ] as const;
  const profile = [
    [-1, 0.55],
    [-0.65, 1],
    [0.68, 1],
    [1, 0.36],
    [0.69, -1],
    [-0.89, -1],
  ] as const;
  for (const [u, r, h] of segments) {
    const edge = profile.map(([a, b]) => pc(u, h * b, r * a));
    for (let j = 0; j < 6; j++) {
      const m = (j + 1) % 6;
      if (prev) g.quad(prev[j]!, prev[m]!, edge[m]!, edge[j]!, [shell, titanium, shell, '#293843', shadow, shadow][j]!);
      if (u === 16 || u === -15) g.tri(edge[j]!, edge[m]!, pc(u, 0, 0), shadow);
    }
    prev = edge;
  }
  for (const s of [-1, 1]) {
    const p = (u: number, v: number, w: number): V => pc(u, v, w * s);
    g.quad(p(-13, 1.34, 2.2), p(-18, 0.38, 7), p(-12, 0.22, 7), p(-2, 0.85, 2.15), shell);
    g.quad(p(-12, 0.22, 7), p(-2, 0.85, 2.15), p(-2, -0.5, 2.14), p(-12, -0.67, 7), shadow);
    g.quad(p(-9, 1, 1.31), p(-13, 4.16, 4.28), p(-10, 4.71, 4.7), p(-4, 1, 1.17), shell);
    g.tri(p(-13, 4.16, 4.28), p(-10, 4.71, 4.7), p(-14, 5, 4.33), running);
    g.rod(p(-17, 0, 4.31), p(-5, 0.1, 3.97), 1.14 * k, shadow, 4);
    g.rod(p(-17.41, 0, 4.31), p(-16.5, 0, 4.31), 1.02 * k, titanium, 4);
    g.glow(...p(-17.65, 0, 4.31), k * 4.27, '#9ae7e0', 1.64);
    g.tri(p(-17.73, 0.44, 4.31), p(-17.73, -0.49, 4.31), p(-29.2, 0.06, 4.31), '#d5f4dc');
    g.tri(p(-22, 0.21, 4.31), p(-22, -0.22, 4.31), p(-58, 1.13, 4.18), '#e3bb92');
    g.quad(p(1, 1.03, 2.87), p(8, 1.03, 2.55), p(8, 0.58, 2.55), p(1, 0.58, 2.87), running);
    g.quad(p(-4, -1.6, 0.62), p(-0.6, -3.08, 0.82), p(1, -3.06, 0.8), p(4, -1.41, 0.68), shadow);
    if ((t * 1.4 + 0.55 * s + 1) % 1 < 0.235) g.glow(...p(-15, 0.42, 7.31), k * 2.81, '#ff5326', 1.3);
  }
  g.glow(...pc(16.1, 0, 0.2), 2.23 * k, '#faca8f', 0.89);
}
/** A ground burst at (x, y, z), radius `r`, at phase `p` of its life (nothing outside [0, 1]). */
export function burst(g: G, x: number, y: number, z: number, r: number, p: number, _t: number): void {
  if (p < 0 || p > 1) return;
  const e = 1 - p;
  g.glow(x, y + 0.45 * r, z, r * 3 * e, '#ff5b23', 1.8 * e);
  g.glow(x, y + 0.3 * r, z, r * 2.1 * e, '#ffe294', 2.85 * e);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      rho = r * (1.2 + sin(53.21 * i) * 0.84),
      h = r * (1.3 + 0.84 * cos(2.28 * i));
    const dx = rho * cos(a),
      dz = rho * sin(a),
      v = p * 1.8;
    const k: V = [x + v * dx, y + max(0, h * v * (1.9 - v)), z + v * dz];
    g.tri(
      k,
      [k[0] - 0.064 * r * e, k[1] + 0.14 * r * e, k[2] - 0.08 * r * e],
      [x + v * 0.81 * dx, y + h * v * (1.7 - v), z + v * 0.81 * dz],
      i % 3 ? '#d36b38' : '#422528',
    );
    if (i < 6) g.glow(...k, r * 0.63, '#ff8a46', e * 1.3);
  }
}
/** The convoy, ships, firefight, bursts, cinders and sparks at clock `t`, seconds. */
export function conflict(g: G, t: number): void {
  ships(g, t);
  convoy(g, t, 0);
  convoy(g, t, 1);
  for (let j = 0; j < 16; j++) {
    const [x, y, z, s, h] = squad[j]!,
      [tx, ty, tz] = squad[(j + 7) % 24]!;
    const a: V = [x - s * 1.27, y + 1.32 * h, z],
      b: V = [tx, ty + 0.91, tz];
    const p = (t * (1.23 + 0.18 * sin(39 * j)) + j * 0.491) % 1;
    if (p < 0.24) {
      const m = lerpPoint(a, b, p * 3.8),
        n = lerpPoint(a, b, min(1, p * 3.8 + 0.125));
      const clr = s > 0 ? '#ff8b57' : '#80e6df';
      g.rod(m, n, 0.053, clr, 3);
      g.glow(...m, 0.9, clr, 0.8);
      if (p < 0.07) g.glow(...a, 2.7, clr, 1.9);
    }
    if (p > 0.21 && p < 0.46) g.glow(...b, 1.9, '#ff933f', 1.4);
  }
  for (let j = 0; j < 5; j++) {
    const x = sin(9.342 * j) * 42,
      z = -144 - 11 * cos(4.2 * j);
    const p = ((t + j * 2.01) % 3.81) * 1.05;
    burst(g, x, height(x, z), z, 2.33 + 0.72 * cos(j), p, t);
  }
  // Downed spears continue to bleed cinders, even across the wide shot.
  for (let i = 0; i < 45; i++) {
    const a = t * 0.21 + i * 1.51,
      p = (t * 0.26 + i * 0.361) % 1;
    const x = (i % 2 === 0 ? 21 : -21) + sin(a) * 4,
      z = -105 + cos(i * 47) * 18 + sin(i + t * 0.7) * 0.91;
    const r = 0.014 + 0.023 * sin(p * PI),
      y = p * 9;
    g.tri([x - r, y, z], [x + r, y, z], [x + 0.05, y + r * 3, z], '#ffa261');
    if (i % 4 === 0) g.glow(x, y, z, 0.44, '#ff6341', 0.78);
  }
  for (const s of [-1, 1]) g.glow(2.69 * s, 3.3, -87.33, 1.42, '#e28841', 0.41 + 0.08 * sin(t * 7));
  g.glow(10, 6.7, -45.2, 4, '#ff452e', 0.34 + sin(t * 12) * 0.06);
  const tick = (t * 0.83) % 1;
  if (tick < 0.134) g.glow(13, 9.67, -43, 4, '#76b5dc', 1.18);
  for (let j = 0; j < 21; j++) {
    const q = (t * 1.45 + 0.241 * j) % 1;
    const x = 12.13 + cos(j * 4.316) * q * 2.34,
      y = 11.35 - 6.45 * q * q,
      z = -44.91 + sin(j * 5.4) * q * 2.11;
    g.tri(
      [x, y, z],
      [x + 0.036, y - 0.08, z + 0.033],
      [x + 0.074 * sin(j), y - 0.24 * q, z - 0.02],
      j % 3 ? '#ff924a' : '#fff5ce',
    );
    if (j % 3 === 0) g.glow(x, y, z, 0.34, '#ff8a51', (1 - q) * 1.25);
  }
}
