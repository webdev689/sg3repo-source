// The war around the wreck, drawn each frame from the clock: the Panther convoy, the ships and search escorts, the
// infantry's firefight across the aqueduct, the ground bursts and the cinders and sparks at the hull.
import type { G } from '../render/g.ts';
import { ships } from './airTraffic.ts';
import { breachArc, convoyAt, groundBurst } from './conflictClock.ts';
import { height } from './ground.ts';
import { atan2, cos, lerpPoint, max, min, panthers, PI, round, sin, sm, tau, type V } from './kit.ts';
import { wisp } from './paint.ts';
import { fronts } from './fronts.ts';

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
/** The convoy, ships, firefight, bursts, cinders and sparks at clock `t`, seconds. */
export function conflict(g: G, t: number, traffic = true, steady = false): void {
  ships(g, t, steady);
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
