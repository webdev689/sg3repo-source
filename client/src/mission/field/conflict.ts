// The war around the wreck, drawn each frame from the clock: the Panther convoy, the ships and search escorts, the
// infantry's firefight across the aqueduct, the ground bursts and the cinders and sparks at the hull.
import type { G, Point } from '../render/g.ts';
import { height, roadZ } from './ground.ts';
import { atan2, cos, lerpPoint, max, min, panthers, PI, round, sin, sm, tau, type V } from './kit.ts';
import { wisp } from './paint.ts';
import { fronts } from './fronts.ts';

export function convoyAt(t: number, i: number) {
  const x = t * 12.8 - 102 - [0, 15, 39][i]! + 2.3 * sin(t * 0.32 + i * 3);
  const u = ((((x + 143) % 286) + 286) % 286) - 143,
    z = roadZ - 1.56 + (i % 2) * 3.54 + 0.39 * sin(t * 0.41 + 1.43 * i);
  return { x: u, z };
}

function convoy(g: G, t: number, i: number): void {
  const { x: u, z } = convoyAt(t, i);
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
// The cruiser screen crosses above three distant battle lines. The player never sees these hulls
// skimming a rooftop. The separate Fletcher close-support pass remains tied to the extraction cue.
export function airframe(t: number, i: number) {
  if (i >= 10) {
    // A nearer formation gives parallax as the survey dives below it.
    const j = i - 10;
    return { x: ((t * 21 + 524 - j * 33) % 1280) - 640, y: 132 + j * 6, z: -70 - j * 7 - (j % 2) * 17 };
  }
  const leader = i < 4;
  // A pair of interceptors returns against the flow of the convoy.
  const velocity = [9.1, 11.6, 8.3, 12.2, 21.3, -23.8, 16.2, 19.6, -17.4, 26.2][i]!;
  const offset = leader ? [-192, -103, 54, 178][i]! : -146 + (i - 4) * 53;
  const x = ((((t * velocity + offset + 640) % 1280) + 1280) % 1280) - 640;
  const y = leader ? 151 + 17 * i + 3 * sin(t * 0.21 + i) : 117 + (i % 3) * 11 + 2 * sin(i + t * 0.48);
  const z = (leader ? -391 - i * 28 : -263 - (i - 4) * 18) + 6 * sin(t * 0.11 + 2.1 * i);
  return { x, y, z };
}
function ships(g: G, t: number) {
  for (let i = 0; i < 13; i++) {
    const { x, y, z } = airframe(t, i);
    if (g.project(x, y, z).depth < -110) continue;
    if (i >= 10) {
      escort(g, t, x, y, z, i === 10 ? 1.65 : 1, i);
      continue;
    }
    if (i < 4) {
      escort(g, t, x, y, z, i === 2 ? 2.7 : 1.63, i);
      continue;
    }
    const facing = i === 5 || i === 8 ? -1 : 1;
    const dir = i % 3 === 0 ? '#8ee0e2' : '#e99262';
    for (const d of [-1, 1]) {
      g.quad(
        [x + facing * 9, y, z],
        [x - facing * 5, y + d * 1.06, z + 8 * d],
        [x - facing * 9, y + d * 0.72, z + 6 * d],
        [x - facing * 5, y, z],
        '#172832',
      );
      g.rod(
        [x - facing * 6, y + d * 0.8, z + d * 1.41],
        [x + facing * 5, y + d * 0.62, z + d * 0.11],
        1.04,
        '#182331',
        5,
      );
      g.rod(
        [x - facing * 6, y + d * 0.8, z + d * 1.41],
        [x - facing * 8, y + d * 2.47, z + d * 2.44],
        0.62,
        '#374752',
        4,
      );
      g.glow(x - facing * 6, y, z + d, 4, dir, 1.3);
      g.tri(
        [x - facing * 6, y - 0.33, z + d],
        [x - facing * 6, y + 0.33, z + d],
        [x - facing * 61, y + 1.6, z + d * 2],
        dir,
      );
    }
  }
}
// These search escorts are low-detail silhouettes, banked into sun. A
// ventral sensor and two engine clusters keep the leading edge distinct.
export function escort(g: G, t: number, x: number, y: number, z: number, k: number, i: number): void {
  const bank = 0.17 + 0.09 * sin(t * 0.27 + i);
  const pc = (a: number, b: number, c: number): V => [x + k * a, y + k * (b + c * bank), z + k * (c - b * bank)];
  escortHull(g, t, pc, k, i);
}

/** The same cruiser on patrol, in the line of battle, and falling from it. Its bow is local +X. */
export function escortHull(
  g: G,
  t: number,
  pc: (a: number, b: number, c: number) => Point,
  k: number,
  i: number,
  running = '#d99768',
  engines = true,
  steady = false,
) {
  const shadow = '#16232e',
    shell = '#30404a',
    titanium = '#596369';
  let prev: Point[] | undefined;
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
  // A pair of armoured engine nacelles, an offset dorsal mast and ceramic heat panels
  // resolve individually as the camera drops below the nearest three escorts.
  if (i >= 10) {
    g.rod(pc(-12.3, 2.14, 0), pc(-3, 2.25, 0), 0.95 * k, shadow, 5);
    g.rod(pc(-9, 2.93, 0.5), pc(-10.15, 4.94, 0.5), 0.155 * k, titanium, 4);
    g.rod(pc(-10.15, 4.94, 0.5), pc(-10.2, 5.25, 0.5), 0.18 * k, running, 4);
    for (let j = 0; j < 6; j++) {
      const u = -2 + j * 1.64,
        h = 2.26 - j * 0.044;
      g.quad(
        pc(u, h, -1.38),
        pc(u + 1.37, h, -1.38),
        pc(u + 1.37, h, 1.38),
        pc(u, h, 1.38),
        j % 2 ? '#44616a' : '#526671',
      );
    }
  }
  for (const s of [-1, 1]) {
    const p = (u: number, v: number, w: number) => pc(u, v, w * s);
    g.quad(p(-13, 1.34, 2.2), p(-18, 0.38, 7), p(-12, 0.22, 7), p(-2, 0.85, 2.15), shell);
    g.quad(p(-12, 0.22, 7), p(-2, 0.85, 2.15), p(-2, -0.5, 2.14), p(-12, -0.67, 7), shadow);
    g.quad(p(-9, 1, 1.31), p(-13, 4.16, 4.28), p(-10, 4.71, 4.7), p(-4, 1, 1.17), shell);
    g.tri(p(-13, 4.16, 4.28), p(-10, 4.71, 4.7), p(-14, 5, 4.33), running);
    g.rod(p(-17, 0, 4.31), p(-5, 0.1, 3.97), 1.14 * k, shadow, 4);
    if (i >= 10) {
      for (const u of [-15.4, -13.8, -8.5]) {
        g.rod(p(u, 0.036, 4.31), p(u + 0.73, 0.036, 4.31), 1.31 * k, u === -13.8 ? running : shell, 6);
      }
      g.rod(p(-17.56, 0, 4.31), p(-17.31, 0, 4.31), 0.74 * k, '#9ae7e0', 6);
      g.rod(p(-17.5, 0.07, 1.1), p(-12.58, 0.07, 1.1), 0.76 * k, shell, 6);
      g.rod(p(-17.66, 0.07, 1.1), p(-17.4, 0.07, 1.1), 0.52 * k, running, 6);
      g.quad(p(-13.7, 0.87, 4.14), p(-14.87, 0.68, 5.97), p(-14.21, 0.63, 5.97), p(-13.09, 0.82, 4.14), running);
    }
    g.rod(p(-17.41, 0, 4.31), p(-16.5, 0, 4.31), 1.02 * k, titanium, 4);
    if (engines) {
      g.glow(...p(-17.65, 0, 4.31), k * 4.27, '#9ae7e0', 1.64);
      g.tri(p(-17.73, 0.44, 4.31), p(-17.73, -0.49, 4.31), p(-29.2, 0.06, 4.31), '#d5f4dc');
      g.tri(p(-22, 0.21, 4.31), p(-22, -0.22, 4.31), p(-58, 1.13, 4.18), '#e3bb92');
    }
    g.quad(p(1, 1.03, 2.87), p(8, 1.03, 2.55), p(8, 0.58, 2.55), p(1, 0.58, 2.87), running);
    g.quad(p(-4, -1.6, 0.62), p(-0.6, -3.08, 0.82), p(1, -3.06, 0.8), p(4, -1.41, 0.68), shadow);
    if (engines && !steady && (t * 1.4 + 0.55 * s + 1) % 1 < 0.235)
      g.glow(...p(-15, 0.42, 7.31), k * 2.81, '#ff5326', 1.3);
  }
  if (engines) g.glow(...pc(16.1, 0, 0.2), 2.23 * k, '#faca8f', 0.89);
}
/** A ground burst at (x, y, z), radius `r`, at phase `p` of its life (nothing outside [0, 1]). */
export function burst(g: G, x: number, y: number, z: number, r: number, p: number, _t: number, light = 1): void {
  if (p < 0 || p > 1) return;
  const e = 1 - p;
  g.glow(x, y + 0.45 * r, z, r * 3 * e, '#ff5b23', 1.8 * e * light);
  g.glow(x, y + 0.3 * r, z, r * 2.1 * e, '#ffe294', 2.85 * e * light);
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
    if (i < 6 && light > 0.2) g.glow(...k, r * 0.63, '#ff8a46', e * 1.3 * light);
  }
}
// Remote artillery. A staggered pair of rounds rises from each battery, curves over
// its district, and lights the target as the projectile reaches it.
function artillery(g: G, t: number) {
  for (const [i, site] of fronts.entries()) {
    if (i === 0) continue;
    const sign = i === 1 ? 1 : -1;
    const x = site.x - sign * 76,
      z = site.z + 56;
    const foot: V = [x, height(x, z) + 3, z];
    for (let j = 0; j < 2; j++) {
      const phase = (t + [0, 1.47, 2.22, 0.93][i]! + j * 0.31) % (4.1 + i * 0.41);
      if (phase > 3.65) continue;
      const endX = site.x + sign * (site.spread - j * 11),
        endZ = site.z + 13 * j;
      const target: V = [endX, height(endX, endZ), endZ];
      if (phase > 2.2) {
        burst(g, ...target, 11, (phase - 2.2) / 1.45, t);
        continue;
      }
      const projectile = (u: number): V => {
        const p = lerpPoint(foot, target, u);
        p[1] += 4 * u * (1 - u) * (34 + i * 6 + j * 7);
        return p;
      };
      const u = phase / 2.2,
        p = projectile(u);
      const glow = i === 1 ? '#99e4e2' : '#ffb359';
      if (u < 0.15) g.glow(...foot, 13, glow, 2.4 * (1 - u / 0.15));
      g.glow(...p, 6.2, glow, 2.2);
      if (u > 0) g.rod(p, projectile(max(0, u - 0.124)), 0.36, glow, 4);
      for (let k = 1; k <= 9; k++) {
        if (k * 0.029 >= u) break;
        const tail = projectile(u - k * 0.029);
        const w = min(1, 1.18 - 0.113 * k) * 2.3;
        g.sprite(wisp(3), ...tail, w, w * 0.87);
      }
    }
  }
}
/** The visible ground flashes, with seconds since impact for the distant report. */
export function groundBurst(t: number, i: number, j: number) {
  const front = fronts[i]!;
  const x = front.x + sin(j * 4.73 + i) * front.spread * 1.23;
  const z = front.z + cos(j * 10.2 + i * 3) * 9.81;
  const age = (t + 2.73 * j + i * 1.6) % (4.33 + i * 0.19);
  return { x, z, age };
}

export const breachArc = { x: 13, y: 9.67, z: -43, age: (t: number) => ((t * 0.83) % 1) / 0.83 };

/** The convoy, ships, firefight, bursts, cinders and sparks at clock `t`, seconds. */
export function conflict(g: G, t: number, traffic = true): void {
  ships(g, t);
  artillery(g, t);
  if (traffic) for (let i = 0; i < 3; i++) convoy(g, t, i);
  for (const i of fronts.keys()) {
    for (let j = 0; j < 3; j++) {
      const { x, z, age } = groundBurst(t, i, j);
      burst(g, x, height(x, z), z, (i === 0 ? 2.6 : 6.3) + 0.59 * cos(j), age * 0.89, t);
    }
  }
  // Downed spears continue to bleed cinders, even across the wide shot.
  for (let i = 0; i < 45; i++) {
    const a = t * 0.21 + i * 1.51,
      p = (t * 0.26 + i * 0.361) % 1;
    const x = (i % 2 === 0 ? 47 : -47) + sin(a) * 4,
      z = -105 + cos(i * 47) * 18 + sin(i + t * 0.7) * 0.91;
    const r = 0.014 + 0.023 * sin(p * PI),
      y = p * 9;
    g.tri([x - r, y, z], [x + r, y, z], [x + 0.05, y + r * 3, z], '#ffa261');
    if (i % 4 === 0) g.glow(x, y, z, 0.44, '#ff6341', 0.78);
  }
  for (const s of [-1, 1]) {
    g.glow(2.69 * s, 3.3, -87.33, 1.42, '#e28841', 0.41 + 0.08 * sin(t * 7));
    g.glow(3.75 * s, 4, -87.86, 2.42, '#f7944b', 0.34);
  }
  g.glow(10, 6.7, -45.2, 4, '#ff452e', 0.34 + sin(t * 12) * 0.06);
  if (breachArc.age(t) < 0.134 / 0.83) g.glow(breachArc.x, breachArc.y, breachArc.z, 4, '#76b5dc', 1.18);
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
