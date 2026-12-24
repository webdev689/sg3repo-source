// The Fletcher strafe pass, drawn from the strike clock: the fighter, its guns tracking the ground, its exhaust and
// wing wash, and the impact track it leaves across the apron.
import { pantherLine } from '../../platform/panthers.ts';
import type { G, Point } from '../render/g.ts';
import type { Crater } from './apron.ts';
import { burst } from './conflict.ts';
import { cl, cos, floor, hypot, lerpPoint, max, min, sin, sm, tau, type V } from './kit.ts';
import { wisp } from './paint.ts';

export type Track = readonly (readonly [number, number] | null)[];
type Depth = (x: number, z: number) => number;

// The right barrel leads by half a cycle. Read both the hot tracer and the
// cooled scar from the same interleaved position, even after the actor retires.
export function strikePoint(track: Track, side: number, index: number, depth: Depth): V {
  const slot = index * 2 + (side < 0 ? 1 : 0);
  // A load directly at extraction has no saved track. Keep the three
  // reserved marks under the hulls on that load as well.
  const tank = pantherLine.find((lane) => lane.slot === slot);
  const [x, z] =
    track[slot] ??
    (tank
      ? [tank.x, tank.z]
      : [11.3 * sin(index * 0.29) + side * 1.21, -120 + index * 0.53 + sin(index * 2.97) * 1.45]);
  return [x, 0.12 - depth(x, z), z];
}
export type Place = (x: number, y: number, z: number) => Point;

const rate = 10.4;
const flight = 0.64;
const phase = (t: number, side: number) => (t - 1.55) * rate + (side + 1) * 0.25;

// Keep a finite streak behind the tip. It reaches the mark on the kill
// tick and runs out against the ground, never sitting on a live soldier.
export function strikeTrail(muzzle: V, target: V, beat: number): [V, V] | null {
  const progress = beat / flight;
  const tip = cl(progress),
    tail = cl(progress - 0.31);
  return tip > tail ? [lerpPoint(muzzle, target, tail), lerpPoint(muzzle, target, tip)] : null;
}

// Autonomous Fletcher. Twin swept spars, paired slung rotary weapons,
// a ventral rangefinder and two distinct exhaust throats. No canopy.
const low = '#131d25',
  high = '#505d61',
  edge = '#828a82',
  side = '#353e44',
  warm = '#a64c32',
  paint = '#d98c51',
  cyan = '#acebdb';
/** The fighter itself, wherever `p` puts it: all of it but its guns, which turn by themselves. */
export function airframe(g: G, p: Place): void {
  const bar = (a: V, b: V, r: number, c: string, n = 5): void => g.rod(p(...a), p(...b), r, c, n);
  const panel = (a: V, b: V, c: V, d: V, k: string): void => g.quad(p(...a), p(...b), p(...c), p(...d), k);
  let old: Point[] | undefined;
  for (const [z, w, h, y] of [
    [-5, 0.78, 0.51, 0.04],
    [-3.93, 1.48, 0.93, 0.25],
    [-0.73, 1.47, 1.25, 0.35],
    [2, 0.93, 0.92, 0.17],
    [5.6, 0.49, 0.49, -0.09],
    [6, 0.3, 0.29, -0.19],
  ] as const) {
    const ring = (
      [
        [-0.69, 1],
        [0.69, 1],
        [1, 0.41],
        [1, -0.45],
        [0.42, -1],
        [-0.42, -1],
        [-1, -0.45],
        [-1, 0.41],
      ] as const
    ).map(([a, b]) => p(a * w, b * h + y, z));
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      if (old) g.quad(ring[i]!, old[i]!, old[j]!, ring[j]!, [high, edge, side, side, low, side, side, edge][i]!);
      if (!old || z === 6) g.tri(ring[i]!, ring[j]!, p(0, y, z), low);
    }
    old = ring;
  }
  bar([0, -0.34, 5.98], [0, -0.34, 6.12], 0.23, cyan);
  g.glow(...p(0, -0.34, 6.2), 0.98, cyan, 0.86);
  for (const s of [-1, 1]) {
    const a: V = [s * 1.1, 0.38, 1.87],
      b: V = [s * 7.96, 0.24, -1.9],
      c: V = [s * 8.45, 0.32, -3.37],
      d: V = [s * 1.18, 0.4, -3.68];
    const down = (v: V): V => [v[0], v[1] - 0.44, v[2]];
    panel(a, b, c, d, high);
    panel(...([d, c, b, a].map(down) as [V, V, V, V]), side);
    panel(a, b, down(b), down(a), edge);
    panel(c, b, down(b), down(c), warm);
    panel(c, d, down(d), down(c), low);
    panel([s * 5.8, -0.19, -0.81], [s * 6.43, -0.2, -1.14], [s * 6.7, -0.2, -3.57], [s * 6.07, -0.2, -3.57], paint);
    panel([s * 2.4, 0.79, -2.51], [s * 3.99, 3.42, -5.24], [s * 4.2, 3.51, -6.7], [s * 2.38, 0.43, -5.29], high);
    bar([s * 4, 3.42, -5.24], [s * 4.19, 3.51, -6.67], 0.16, warm);
    bar([s * 2.51, 0.16, -4.77], [s * 2.51, 0.16, 1.6], 0.94, side, 8);
    bar([s * 2.51, 0.16, 1.14], [s * 2.51, 0.16, 1.72], 0.9, edge, 8);
    bar([s * 2.51, 0.16, 1.68], [s * 2.51, 0.16, 1.79], 0.68, low, 8);
    bar([s * 2.51, 0.16, -4.65], [s * 2.51, 0.16, -5.44], 0.79, low, 8);
    bar([s * 2.51, 0.16, -5.35], [s * 2.51, 0.16, -5.54], 0.55, cyan, 8);
    bar([s * 2.51, 0.16, -5.58], [s * 2.51, 0.16, -7.8], 0.28, cyan, 5);
    g.glow(...p(s * 2.51, 0.16, -6), 2.69, cyan, 2.25);
    bar([s * 4.46, -0.11, -2.75], [s * 4.46, -0.11, 0.15], 0.31, low, 6);
    for (let j = 0; j < 3; j++) {
      const z = -1.61 - 0.65 * j;
      bar([s * 4.55, -0.38, z], [s * 5.35, -0.4, z - 0.14], 0.063, edge);
      bar([s * 2.51, -0.77, z], [s * 2.51, -0.77, z - 0.39], 0.18, low);
    }
    panel([s * 2.23, 0.42, 1.81], [s * 2.79, 0.42, 1.81], [s * 2.79, 0.36, 1.81], [s * 2.23, 0.36, 1.81], cyan);
    bar([s * 0.51, -0.7, 1.95], [s * 0.56, -0.77, -0.42], 0.12, edge);
    bar([s * 3.18, 0.22, 1.38], [s * 3.18, 0.22, -0.59], 0.16, warm);
    bar([s * 7.94, 0.15, -3.4], [s * 7.94, 0.14, -1.1], 0.23, low);
    g.glow(...p(s * 7.94, 0.15, -1.1), 0.65, s < 0 ? cyan : '#fe4e26', 1.6);
    // Split wing elevons and exposed hinge blocks. Underside details carry
    // enough value contrast to read in the short backlit overhead shot.
    const xy = (x: number, z: number, y: number): V => [s * x, y, z];
    panel(xy(4.16, -3.64, -0.12), xy(7.52, -3.4, -0.12), xy(7.08, -4.05, -0.37), xy(4.37, -4.39, -0.39), high);
    panel(xy(4.37, -4.39, -0.39), xy(7.08, -4.05, -0.37), xy(7.06, -4.16, -0.49), xy(4.45, -4.51, -0.49), warm);
    panel(xy(3.63, 0.29, -0.29), xy(4.39, -0.06, -0.26), xy(4.36, -3.61, -0.25), xy(3.56, -3.62, -0.29), low);
    panel(xy(4.85, -0.24, -0.26), xy(5.49, -0.65, -0.26), xy(5.71, -3.76, -0.25), xy(5.11, -3.78, -0.25), edge);
    for (let j = 0; j < 4; j++) {
      const u = 4.64 + 0.7 * j;
      panel(
        xy(u, -3.34, -0.27),
        xy(u + 0.19, -3.31, -0.27),
        xy(u + 0.22, -4.01, -0.46),
        xy(u + 0.04, -4.04, -0.46),
        low,
      );
    }
    // Serrated compressor throat, black core, pale spinner and heat band.
    bar([s * 2.51, 0.16, 1.8], [s * 2.51, 0.16, 1.98], 0.19, edge, 6);
    bar([s * 2.51, 0.16, -4.54], [s * 2.51, 0.16, -4.31], 0.96, warm, 8);
    for (let j = 0; j < 9; j++) {
      const a = j * 0.698132,
        b = a + 0.43;
      const r = (angle: number, k: number): V => [s * 2.51 + k * sin(angle), 0.16 + k * cos(angle), 1.804];
      g.tri(p(...r(a, 0.15)), p(...r(b, 0.67)), p(...r(b + 0.25, 0.67)), j % 3 === 1 ? high : side);
    }
    // Thin under-keel rails, the seeker cheek and thermal shutters.
    panel(xy(0.18, 5.72, -0.59), xy(0.39, 5.41, -0.54), xy(0.73, 2.13, -0.76), xy(0.34, 2.11, -0.88), edge);
    panel(xy(0.38, 5.35, -0.57), xy(0.61, 4.78, -0.43), xy(0.74, 3.71, -0.46), xy(0.47, 4.06, -0.67), warm);
    panel(xy(0.86, 0.47, -0.89), xy(1.02, -0.27, -0.87), xy(1.31, -2.81, -0.67), xy(0.82, -2.54, -0.84), high);
    for (let i = 0; i < 4; i++) {
      const z = -0.59 - i * 0.47;
      panel(xy(0.13, z, -0.97), xy(0.49, z, -0.97), xy(0.59, z - 0.19, -0.97), xy(0.18, z - 0.19, -0.97), high);
    }
    // Training stripe on both sides of the stabilizer.
    panel(xy(2.74, -2.98, 1.21), xy(3.03, -3.4, 1.79), xy(3.06, -5.66, 1.72), xy(2.78, -5.51, 1.22), paint);
  }
}
/** Where a gun hangs under a wing, on the airframe: `s` is -1 for the left. */
export const breechOf = (s: number): V => [s * 2.42, -1, 0.27];

/** The fighter `t` seconds into the strike, its guns and their shots. */
export function fletcher(g: G, t: number, track: Track, depth: Depth, steady = false): void {
  const ox = 11 - 2.32 * t,
    oy = 18.6 + max(0, 3.38 - t) ** 2 * 2.76 + max(0, t - 4.28) ** 2 * 11,
    oz = -101 + (t - 4.75) * 30;
  const roll = -0.27 * cl(2.48 - t) + 0.45 * sm((t - 3.3) / 1.63);
  const pitch = 0.17 * max(0, 3.4 - t) - 0.85 * sm((t - 4.1) / 1.6);
  const C = cos(roll),
    S = sin(roll),
    V = cos(pitch),
    U = sin(pitch);
  function p(x: number, y: number, z: number): V {
    const a = x * C - y * S,
      b = x * S + y * C,
      k = z * V + b * U;
    return [ox + a - 0.077 * k, oy + b * V - z * U, oz + k + 0.077 * a];
  }
  airframe(g, p);
  for (const s of [-1, 1]) {
    // Each gimbal follows the strike path. The final round points down
    // behind the nose instead of appearing through the model.
    const breech = p(...breechOf(s));
    const target = (i: number): V => {
      const hit = strikePoint(track, s, i, depth);
      // Strike the crew compartment. Keep the ground scar at its base.
      if (pantherLine.some((lane) => lane.x === hit[0] && lane.z === hit[2])) hit[1] += 1.96;
      return hit;
    };
    const step = phase(t, s),
      k = floor(step);
    const end = target(max(0, min(29, k))),
      reach = hypot(...end.map((e, i) => e - breech[i]!));
    const at = (d: number): V => lerpPoint(breech, end, d / reach);
    g.rod(breech, at(1.86), 0.39, low, 6);
    g.rod(at(1.6), at(1.82), 0.43, warm, 6);
    g.rod(at(1.82), at(2.53), 0.24, side, 6);
    if (k >= 0 && k < 30) {
      const q = step - k,
        muzzle = at(2.6);
      if (steady) {
        // Keep a constant, low barrel light in place of the rotary strobe.
        g.glow(...muzzle, 1.1, '#ff8634', 0.5);
      } else if (q < 0.68) {
        g.glow(...muzzle, 2.24, '#ff8634', 2.67);
        g.glow(...muzzle, 0.93, '#ffffae', 3);
      }
      const trail = strikeTrail(muzzle, end, q);
      if (trail) {
        const [u, v] = trail;
        g.rod(u, v, 0.064, '#ffe6a3', 4);
        if (!steady) g.glow(...v, 1.34, '#ffbe58', 1.32);
      }
    }
    for (let i = max(0, k - 6); i <= min(k, 29); i++) {
      const a = target(i),
        age = (step - i - flight) / 5.85;
      // A dozen hits can overlap on the approach. Keep their smoke,
      // spall and silhouettes visible through the additive falloff.
      burst(g, ...a, 1.38 + 0.31 * sin(i * 63), age, t, steady ? 0.1 : 0.38);
      if (!steady && age > 0.15 && age < 1) g.glow(...a, 2.36, '#fe4c22', 0.32 * (1 - age));
    }
  }
  if (g.cam) slipstream(g, p, t);
}

// The renderer calls this with the aircraft transform after its engine
// throats have been drawn. All effects start aft of the nozzle geometry.
function slipstream(g: G, p: Place, t: number): void {
  const thrust = 1 + 0.13 * sin(t * 61) + 0.06 * cos(t * 93);
  for (const s of [-1, 1]) {
    const at = (x: number, y: number, z: number): Point => p(s * x, y, z);
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6,
        b = a + tau / 6;
      const start = (u: number): Point => at(2.51 + 0.43 * cos(u), 0.16 + 0.43 * sin(u), -5.56);
      g.tri(start(a), start(b), at(2.51, 0.16, -10.2 * thrust), j % 2 ? '#bce8dd' : '#77b3ae');
    }
    const x = at(2.51, 0.18, -8.17);
    g.glow(...x, 1.7, '#aaf3dd', 1.1);
    let trail = at(8.15, 0.27, -3.19);
    for (let j = 1; j <= 6; j++) {
      const q = j / 6;
      const b = at(8.15 + 0.4 * q, 0.27 + sin(q * 4.4 + t * 17) * q * 0.31, -3.19 - q * 25);
      const r = 0.088 * (1 - q);
      g.tri(trail, b, [trail[0] + s * 0.084, trail[1] + r, trail[2]], j > 3 ? '#caa885' : '#eed7ab');
      if (j < 5) g.glow(...b, 1.05, '#f9d19a', 0.23);
      trail = b;
    }
    // Wing wash catches loose material as the fighter skims over the pad.
    if (t > 3.54 && t < 5.61)
      for (let j = 0; j < 11; j++) {
        const q = (j / 11 + t * 1.52) % 1,
          z = -101 + (t - 4.75) * 30 - 17 * q;
        if (z < -124 || z > -88) continue;
        const u = sm((z + 124) / 6) * sm((-88 - z) / 6);
        g.sprite(wisp(2), s * (4.53 + 9 * q), 0.12 + q * q * 0.84, z, (1 + 4 * q) * u, (1 + q) * u);
      }
  }
}

// Impact phase follows the projectile's tip, 0.64 of a shot after release.
// The kill authority remains with the mission. Scorch geometry continues
// through extraction, while the ejecta and muzzle effects expire separately.
/** The strike's 60 impacts at `t` seconds into it: flash, spall, dust, then the cooled scar that stays. */
export function impactTrack(g: G, t: number, track: Track, depth: Depth, craters?: readonly Crater[]): void {
  if (t < 1.5) return;
  for (const s of [-1, 1]) {
    const step = phase(t, s);
    for (let i = 0; i <= min(floor(step - flight + 1e-9), 29); i++) {
      const age = max(0, (step - i - flight) / rate),
        [x, y, z] = strikePoint(track, s, i, depth),
        grade = y - 0.12;
      const h = grade + 0.022 + i * 0.00014 + s * 0.00004;
      // Low blackened lozenge with one incandescent split. The pad and
      // the activation radius are never overwritten by the projected scar.
      const r = 0.57 + 0.19 * sin(i * 11 + s);
      if (hypot(x, z + 101) > 3.27) {
        // Each rim sample follows the actual slope. A single centre
        // height would bury one edge and suspend the other in the air.
        const uneven =
          !craters || craters.some((pit) => (x - pit.x) ** 2 + (z - pit.z) ** 2 < (pit.radius + r * 1.32) ** 2);
        const ground = (u: number, v: number, lift = 0): V => [u, h + lift - (uneven ? grade + depth(u, v) : 0), v];
        const edge = (j: number): V => {
          const ang = (j * tau) / 6 + i * 2.63 + s * 0.83,
            d = r * (0.98 + 0.34 * sin(ang * 4.43));
          return ground(x + d * cos(ang), z + d * sin(ang));
        };
        let a = edge(0);
        const first = a;
        for (let j = 1; j <= 6; j++) {
          const b = j === 6 ? first : edge(j);
          g.tri([x, h, z], a, b, j % 3 === 1 ? '#312421' : '#241c1d');
          a = b;
        }
        g.tri(
          ground(x - r * 0.77, z, 0.002),
          ground(x + 0.79 * r, z - 0.31 * r, 0.002),
          ground(x + 0.1 * r, z + 0.21 * r, 0.002),
          age < 0.17 ? '#ffc66e' : age < 0.58 ? '#bb4a2c' : age < 1 ? '#63291b' : '#171619',
        );
      }
      if (age > 1.28) continue;
      const q = age / 1.28,
        size = (0.47 + 1.93 * q) * sm((1 - q) * 2.7);
      if (size > 0.03) {
        g.sprite(wisp(q < 0.26 ? 3 : q < 0.6 ? 2 : 0), x + q, grade + q * q * 0.82, z, size * 1.46, size * 0.88);
        g.sprite(wisp(q < 0.45 ? 1 : 2), x + 0.39 * q, grade + q * 0.18, z + 0.24, size * 0.69, size * 0.73);
      }
      if (age > 0.68) continue;
      // Lofted basalt and hot spall. Each clod has its own launch velocity.
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4 + i * 4.3,
          k = age / (0.51 + 0.17 * sin(a * 3));
        if (k >= 1) continue;
        const u = x + k * 2.45 * cos(a),
          v = z + k * 2.45 * sin(a),
          y = grade + 0.12 + (4.7 + 3.3 * sin(a * 1.42)) * k * (1 - k);
        const b = 0.076 + 0.055 * cos(a),
          c = 0.13 * cos(k * 12 + j);
        g.tri(
          [u - b, y, v],
          [u + b, y + c, v - 0.11],
          [u + 0.03, y + 0.154, v + 0.09],
          j % 3 === 1 && k < 0.43 ? '#ff973f' : '#292123',
        );
      }
      if (age < 0.18)
        for (let j = 0; j < 4; j++) {
          const a = j * 1.57 + i * 3,
            h = grade + 0.085 + age * 0.59,
            r = age * 8.3 + 0.53;
          const at = (v: number, d: number): V => [x + d * cos(v), h, z + d * sin(v)];
          g.tri(at(a, r - 0.18), at(a + 0.9, r), at(a, r), '#dc7744');
        }
    }
  }
}
