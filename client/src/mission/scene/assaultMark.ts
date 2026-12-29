// The same footprint supplies the world warning and the HUD bearing. Endpoints
// have already been clipped by the room. A second rush starts at the first corner.
import type { Assault, AttackName } from '../../rules/enemies.ts';
import { contactTime } from '../hostiles/assaultPose.ts';
import type { G, Point } from '../render/g.ts';
import { atan2, clamp, cos, hypot, max, mix, pi, sin } from './shared.ts';

export type Floor = (x: number, z: number, feet: number) => number;
export const flat: Floor = (_x, _z, feet) => feet;
type Shape = 'origin' | 'destination' | 'line' | 'firing' | 'chain' | 'fan' | 'safe';
const shapes = {
  bite: 'origin',
  pounce: 'destination',
  rake: 'line',
  latch: 'line',
  ambush: 'destination',
  swipe: 'origin',
  flurry: 'fan',
  slam: 'destination',
  grab: 'line',
  charge: 'line',
  desperation: 'line',
  sweep: 'line',
  pulse: 'line',
  eruption: 'destination',
  discharge: 'origin',
  flankShot: 'firing',
  throw: 'line',
  stomp: 'origin',
  debris: 'destination',
  chainRush: 'chain',
  wallRebound: 'chain',
  execution: 'destination',
  tendril: 'line',
  detonate: 'destination',
  corruption: 'destination',
  order: 'safe',
  barrage: 'destination',
  guard: 'safe',
  whip: 'line',
  hatch: 'safe',
  rupture: 'origin',
  grenade: 'destination',
  advance: 'firing',
  flank: 'firing',
  roll: 'safe',
  suppress: 'line',
  brace: 'line',
  bash: 'line',
  breach: 'destination',
  relocate: 'safe',
  mark: 'safe',
  predict: 'line',
  trap: 'destination',
  photon: 'line',
  torrent: 'line',
  lance: 'line',
  salvo: 'destination',
} satisfies Record<AttackName, Shape>;

export function segment(a: Assault, i: number) {
  const shape = shapes[a.move];
  const to = a.lanes[i] ?? a.target;
  const from =
    shape === 'chain' && i > 0
      ? (a.lanes[i - 1] ?? a.origin)
      : shape === 'firing'
        ? a.path
        : shape === 'destination'
          ? to
          : a.origin;
  return { shape, from, to: shape === 'origin' ? a.origin : to };
}

export function threatens(a: Assault, x: number, z: number, i: number, feet?: number) {
  const { shape, from, to } = segment(a, i);
  if (shape === 'safe') return false;
  const dx = x - from[0],
    dz = z - from[2],
    vx = to[0] - from[0],
    vz = to[2] - from[2];
  const along = dx * vx + dz * vz;
  if (shape === 'fan')
    return (
      (feet === undefined || Math.abs(feet - from[1]) < 1.4) &&
      hypot(dx, dz) <= a.radius &&
      along >= 0.5 * hypot(dx, dz) * hypot(vx, vz)
    );
  const u = clamp(along / max(0.00001, vx * vx + vz * vz));
  const high = feet === undefined ? 0 : feet - mix(from[1], to[1], u);
  const tall =
    shape === 'origin'
      ? a.move === 'bite'
        ? 0.7
        : a.move === 'swipe'
          ? 1.52
          : 1.5
      : shape === 'destination'
        ? ['trap', 'corruption', 'slam'].includes(a.move)
          ? 0.48
          : 1.25
        : ['latch', 'whip', 'rake'].includes(a.move)
          ? 0.66
          : 1.28;
  const reached = a.move === 'stomp' ? high < 0.32 && high >= -0.6 : Math.abs(high) < tall;
  return reached && hypot(dx - u * vx, dz - u * vz) <= a.radius;
}

// A band inside the boundary, with a contrasting tooth every quarter. The
// outer edge stays on the promised radius throughout the attack.
export function ring(g: G, at: Point, r: number, color: string, floor: Floor, turn = 0, arc = pi * 2, width = 0.055) {
  if (r < 0.01) return;
  const n = arc < pi ? 10 : g.cam.economy || r < 1 ? 12 : 24;
  const node = (a: number, d: number): Point => {
    const x = at[0] + sin(a) * d,
      z = at[2] + cos(a) * d;
    return [x, floor(x, z, at[1]) + 0.06, z];
  };
  let a = node(turn, r),
    b = node(turn, max(0, r - width));
  for (let i = 1; i <= n; i++) {
    const t = turn + (i / n) * arc,
      tooth = i % (n / 4) === 0;
    const c = node(t, r),
      d = node(t, max(0, r - width * (tooth ? 3 : 1)));
    g.quad(a, b, d, c, tooth ? '#ffddb0' : color);
    a = c;
    b = d;
  }
}
function lane(g: G, from: Point, to: Point, r: number, color: string, floor: Floor) {
  const vx = to[0] - from[0],
    vz = to[2] - from[2],
    length = hypot(vx, vz);
  if (length <= 0.001) return ring(g, from, r, color, floor);
  const n = clamp(Math.ceil(length / 1.15), 1, 18);
  function node(t: number, w: number): Point {
    const x = from[0] + vx * t + (w * vz) / length,
      z = from[2] + vz * t - (w * vx) / length;
    return [x, floor(x, z, mix(from[1], to[1], t)) + 0.055, z];
  }
  for (const s of [-1, 1]) {
    const edge = r * s,
      inner = max(0, r - 0.049) * s;
    let a = node(0, edge),
      b = node(0, inner);
    for (let i = 1; i <= n; i++) {
      const c = node(i / n, edge),
        d = node(i / n, inner);
      g.quad(a, b, d, c, color);
      a = c;
      b = d;
    }
  }
  const yaw = atan2(vx, vz);
  ring(g, to, r, color, floor, yaw - pi / 2, pi);
  ring(g, from, r, color, floor, yaw + pi / 2, pi);
}

export function pendingStrike(a: Assault) {
  if (a.held || a.victim === 0xffffffff || a.beat >= a.hits || a.age >= a.wind + a.active) return false;
  return a.move !== 'latch' || a.beat === 0;
}

export function markAttack(g: G, a: Assault, floor: Floor) {
  if (shapes[a.move] === 'safe' || a.radius <= 0 || !pendingStrike(a)) return;
  const count = max(1, a.lanes.length);
  const first = a.lanes.length ? a.beat : 0;
  for (let i = first; i < count; i++) {
    const { shape, from, to } = segment(a, i);
    const left = contactTime(a, max(i, a.beat)) - a.age;
    const color = left < 0.21 ? '#ffb491' : '#ff473b';
    if (shape === 'fan') {
      const yaw = atan2(to[0] - from[0], to[2] - from[2]);
      ring(g, from, a.radius, color, floor, yaw - pi / 3, (pi * 2) / 3);
      for (const sign of [-1, 1]) {
        const x = from[0] + a.radius * sin(yaw + (sign * pi) / 3),
          z = from[2] + a.radius * cos(yaw + (sign * pi) / 3);
        g.rod([from[0], from[1] + 0.05, from[2]], [x, floor(x, z, from[1]) + 0.05, z], 0.018, color, 3);
      }
    } else if (shape === 'origin' || shape === 'destination') {
      ring(g, to, a.radius, color, floor);
      if (a.radius > 0.7 && left > 0 && !g.cam.economy)
        ring(g, to, a.radius * clamp(0.05 + (0.85 * left) / max(a.wind, 0.001)), '#f27549', floor, 0, pi * 2, 0.021);
    } else lane(g, from, to, a.radius, color, floor);
  }
}
