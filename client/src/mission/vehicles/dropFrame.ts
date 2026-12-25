// A vehicle sent down from orbit: the beacon's beam, the hull falling in its steel frame, the frame's jets, and the
// frame flying off again once the springs have settled (`Vehicles Come Down From Orbit as the Meerkat Does`).
import { cl, cos, max, sin, sm, tau, type V } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import type { G, Point } from '../render/g.ts';

/** The beam's colors: its shell, its core, its glow and the ring on the ground. An enemy's on a battlefield is red. */
const beams = {
  own: ['#4d9c84', '#d5ffe8', '#8df0c4', '#a9ffd9'],
  foe: ['#a8483c', '#ffe3d8', '#f28a76', '#ffb3a2'],
} as const;

/** Seconds from the call: the beam, the fall, the ground, and the frame letting go. */
const BEAM = 0.66;
const LOCK = 1.39;
export const LANDS = 2.39;
export const LEAVES = 0.85;

/** How high over the ground the vehicle hangs, `age` seconds after the call. Nothing shows until the beam locks. */
export function fallHeight(age: number): number | undefined {
  if (age < LOCK) return;
  const u = cl(age - LOCK);
  return 92 * (1 - u) ** 2 + 4 * (1 - u);
}

function frame(
  g: G,
  [x, y, z]: Point,
  yaw: number,
  half: number,
  long: number,
  jets: number,
  t: number,
  steady: boolean,
  size: number,
) {
  const [c, s] = [cos(yaw) * size, sin(yaw) * size];
  const at = (u: number, v: number, w: number): V => [x + u * c - w * s, y + v * size, z + u * s + w * c];
  const steel = ['#4d5a5f', '#38444a', '#26323a'] as const;
  for (const a of [-1, 1]) {
    g.rod(at(a * half, 2.02, -long), at(a * half, 2.02, long), 0.11 * size, steel[0], 4);
    g.rod(at(-half, 2.02, a * long), at(half, 2.02, a * long), 0.11 * size, steel[1], 4);
    g.rod(at(-half, 2.02, a * long), at(half, 2.02, -a * long), 0.06 * size, steel[1], 4);
    for (const b of [-1, 1]) {
      g.rod(at(a * half, 2.02, b * long), at(a * half * 1.06, 0.5, b * long * 0.92), 0.08 * size, steel[0], 4);
      g.rod(
        at(a * half * 1.06, 0.5, b * long * 0.92),
        at(a * half * 0.8, 0.42, b * long * 0.8),
        0.07 * size,
        '#c5813a',
        4,
      );
      const can = at(a * half, 2.14, b * long);
      g.rod([can[0], can[1] - 0.24 * size, can[2]], [can[0], can[1] + 0.42 * size, can[2]], 0.2 * size, steel[2], 7);
      g.rod([can[0], can[1] - 0.34 * size, can[2]], [can[0], can[1] - 0.2 * size, can[2]], 0.26 * size, steel[0], 7);
      if (jets <= 0) continue;
      const reach = (1.7 + (steady ? 0 : 0.35 * sin(t * 61 + a * 3 + b))) * jets * size;
      const foot: Point = [can[0], can[1] - 0.36 * size, can[2]];
      for (const [r, hue] of [
        [0.21 * size, '#6fc8d8'],
        [0.1 * size, '#e8ffff'],
      ] as const)
        for (const [dx, dz] of [
          [r, 0],
          [0, r],
        ] as const)
          g.tri(
            [foot[0] - dx, foot[1], foot[2] - dz],
            [foot[0] + dx, foot[1], foot[2] + dz],
            [foot[0], foot[1] - reach * (r > 0.15 * size ? 1 : 0.6), foot[2]],
            hue,
          );
      g.glow(...foot, 1.6 * jets * size, '#7fd9ea', 1.1);
    }
  }
}

/** Everything of a delivery but the vehicle itself, `age` seconds after the call, at the spot it was called to. `size`
 *  is the vehicle's: how many times the approved drop's. */
export function drawDrop(
  g: G,
  spot: Point,
  yaw: number,
  age: number,
  t: number,
  steady: boolean,
  size: number,
  foe = false,
) {
  const [x, y, z] = spot,
    [outer, core, glow, ring] = beams[foe ? 'foe' : 'own'];
  if (age > BEAM && age < LANDS + 0.2) {
    const on = sm((age - BEAM) / 0.3) * (1 - sm((age - LANDS) / 0.2));
    for (const [r, hue] of [
      [0.34, outer],
      [0.13, core],
    ] as const)
      g.rod([x, y, z], [x, y + 260, z], r * on, hue, 6);
    for (let i = 0; i < 7; i++) g.glow(x, y + 1 + i * i * 4.2, z, (3.2 + i) * on, glow, steady ? 0.3 : 0.55);
    for (let i = 0; i < 24; i++) {
      const [a, b] = [(i * tau) / 24, ((i + 0.6) * tau) / 24];
      const r = (2.7 - 0.6 * on) * size;
      g.rod([x + r * cos(a), y + 0.09, z + r * sin(a)], [x + r * cos(b), y + 0.09, z + r * sin(b)], 0.05, ring, 3);
    }
  }
  const high = fallHeight(age);
  if (high === undefined) return;
  const gone = age - LANDS - LEAVES;
  const rise = gone > 0 ? 2.1 * gone * gone + 17 * max(0, gone - 0.7) ** 2 : 0;
  if (rise < 90) {
    const slowing = age < LANDS ? sm((age - LOCK - 0.5) / 0.12) : gone > 0 ? 1 : 0;
    frame(g, [x, y + high + rise, z], yaw, 1.06, 1.32, slowing, t, steady, size);
  }
  // Dust off the ground under the jets, then dirt from all four corners as it lands.
  const landed = age - LANDS;
  const blown = age < LANDS ? sm((age - LOCK - 0.55) / 0.3) : 1 - sm(landed / 1.1);
  if (blown > 0.02)
    for (let i = 0; i < 20; i++) {
      const p = (t * 1.6 + i / 20) % 1,
        a = i * 2.4;
      const r = (1.2 + p * 5.4) * size,
        w = (0.8 + 2.4 * p) * blown * sm((1 - p) * 2.4);
      g.sprite(wisp(i % 3 ? 2 : 0), x + r * cos(a), y + 0.03 + 0.3 * p, z + r * sin(a), w * 1.5, w * 0.7);
    }
  if (landed > 0 && landed < 1.2)
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        v = 2.8 + 3.2 * Math.abs(sin(i * 3.7)),
        h = v * landed - 4.9 * landed * landed;
      if (h < 0) continue;
      const r = 1.5 * size + landed * (2.2 + 2.4 * Math.abs(cos(i * 5.1)));
      g.box(
        x + r * cos(a),
        y + h,
        z + r * sin(a),
        0.16,
        0.12,
        0.2,
        i % 2 ? '#4a3f36' : '#6b5a48',
        a + landed * 9,
        landed * 7,
      );
    }
  if (landed > 0 && landed < 0.16) g.glow(x, y + 0.7, z, 5.5 * (1 - landed / 0.16), '#c8fff0', steady ? 0.3 : 0.9);
}
