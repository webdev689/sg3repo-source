// Your vessel overhead, where its beam and guns fire from, and what comes down: the beam and its foot, each shell's
// streak, the slug's torn air, the flash of a gun deck and the stones the beam lifts.
import { SKY } from '../render/strikeShader.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { SEE } from '../keel/aloft.ts';
import type { Floor } from './debris.ts';
import { add, along, clamp, cos, cross, hypot, max, min, mix, mul, norm, PI, sin, sub, UP, type V } from './kit.ts';

/** How far off the vessel hangs along `SEE` and half its width there. It is drawn larger than so small a ship
 *  would look from orbit, so that you can tell it is yours. */
const FAR = 900;
const HALF = 208;
const UNIT = HALF / 11.2;

/** The vessel as it hangs over an eye along `way`: its middle, the port the beam leaves, and its three gun decks. */
export function vesselOver(eye: V, way: V = SEE) {
  const right = norm(cross(way, UP));
  const over = cross(right, way);
  const at = along(eye, way, FAR);
  const on = (x: number, y: number) => add(at, add(mul(right, x), mul(over, y)));
  return {
    at,
    right: mul(right, HALF),
    up: mul(over, HALF / 2),
    port: on(1.84 * UNIT, -0.61 * UNIT),
    /** Under its keel, where a name can be read. */
    keel: on(0, -0.36 * HALF),
    decks: DECKS.map(([x, y]) => on(x * HALF, y * HALF)) as [V, V, V],
  };
}
export type Vessel = ReturnType<typeof vesselOver>;
/** Where an enemy observer's fire comes from: as high, on the other side of the sky. No ship is drawn there. */
export const enemyOver = (eye: V): Vessel => vesselOver(eye, [-SEE[0], SEE[1], -SEE[2]]);
const DECKS = [
  [-0.36, -0.05],
  [0.02, -0.13],
  [0.42, -0.07],
] as const;
/** Where each deck, and then the port, is on the vessel's picture: -1 to 1 across and down it. */
export const ON_HULL = { decks: DECKS.map(([x, y]) => [x, y * 2] as const), port: [0.164, -0.109] } as const;

/** The beam at a moment: it reaches from `from` to `to` of its way up, `wide` as wide as it is once settled, and its
 *  foot is `land` as bright. */
export interface Shaft {
  at: V;
  from: number;
  to: number;
  wide: number;
  land: number;
  stones: boolean;
}

const ZERO: V = [0, 0, 0];

export class Sky {
  private readonly layer: StrikeLayer;
  private readonly floor: Floor;
  constructor(layer: StrikeLayer, floor: Floor) {
    this.layer = layer;
    this.floor = floor;
  }
  private put(a: V, b: V, c: V, wide: readonly number[], what: number, power: number, seed = 0, kind = 0): void {
    const at = this.layer.sky.next();
    if (at < 0) return;
    this.layer.sky.data.set([...a, ...b, ...c, ...wide, what, power, seed, kind], at);
  }
  /** One flat sheet along the beam, always facing you, as wide as each of `wide` at the ground and at the vessel. */
  private sheet(a: V, b: V, [low, high, glow]: readonly [number, number, number], power: number): void {
    this.put(a, b, ZERO, [low, high, glow, 0.85], SKY.shaft, power);
  }
  /** A shell on its way down (0), the air a slug tore (1) or the line it is aimed along (2). */
  line(a: V, b: V, [low, high]: readonly [number, number], kind: 0 | 1 | 2, power: number, seed: number): void {
    this.put(a, b, ZERO, [low, high, 1, kind === 1 ? 1.1 : 0.95], SKY.tracer, power, seed, kind);
  }
  /** A gun deck going off, `power` from 1 to 0 as it dies. */
  muzzle(at: V, power: number, seed: number): void {
    const { right, up } = this.layer.view;
    const size = 30 * power ** 0.5 + 8;
    this.put(at, mul(right, size), mul(up, size), [0, 0, 0, 0], SKY.muzzle, power, seed);
  }
  /** While the vessel charges, a thread of light finds the beacon and pebbles leave the ground round it. */
  sight(at: V, port: V, charge: number, time: number, steady: boolean): void {
    if (!steady) this.lift(at, min(0.99, charge * charge), time);
    this.sheet(at, port, [0.012 + 0.03 * charge ** 2, 0.9 + 1.8 * charge ** 2, 5], 0.35 + 0.5 * charge);
  }
  beam({ at, from, to, wide, land, stones }: Shaft, port: V, time: number, steady: boolean): void {
    const way = sub(port, at);
    const across = (k: number) => mix(0.62 * wide, 7 * wide, k);
    if (stones) this.lift(at, 1, time);
    if (from < 1)
      this.sheet(along(at, way, from), along(at, way, to), [across(from), across(to), 6], min(1, 0.35 + wide));
    if (from > 0 || land <= 0) return;
    const { eye, right, up } = this.layer.view;
    const size = (2.5 + 0.3 * (steady ? 0 : sin(time * 41))) * land;
    const near = sub(eye, at);
    const c = along(at, near, 0.35 / (hypot(...near) || 1));
    this.put(c, mul(right, size), mul(norm(add(up, [0, 0.6, 0])), size * 0.86), [0, 0, 0, 0], SKY.foot, min(1, land));
  }
  /** Pebbles leave the ground: a little while it charges, then up the beam, burning as they go. */
  private lift(at: V, hard: number, time: number): void {
    const { right, up } = this.layer.view;
    const burning = hard >= 1;
    for (let i = 0; i < 34 * (0.35 + 0.65 * hard); i++) {
      const f = (time * (0.55 + 0.3 * sin(i * 7.1)) * (0.5 + 0.5 * hard) + i * 0.618) % 1;
      const k = f < 0 ? f + 1 : f;
      const turn = i * 2.4 + time * (0.5 + 0.4 * sin(i * 3)) * hard;
      const out = mix(0.7 + 2.5 * ((i * 0.37) % 1), mix(1.4, 0.35, hard), k * k * hard);
      const [x, z] = [at[0] + cos(turn) * out, at[2] + sin(turn) * out];
      const rise = burning ? k * k * (1.6 + 1.7 * ((i * 0.71) % 1)) : hard * 0.8 * sin(k * PI);
      const fade = burning ? sin(min(1, k * 7) * 1.57) * (1 - 0.6 * k) : min(1, hard * 4);
      const size = (0.026 + 0.045 * ((i * 0.53) % 1)) * fade;
      const spin = i + time * (3 + (i % 4)) * hard;
      const [c, s] = [size * cos(spin), size * sin(spin)];
      const middle: V = [x, max(this.floor(x, z), at[1] - 1) + 0.05 + rise, z];
      const [across, high] = [add(mul(right, c), mul(up, s)), add(mul(right, -s), mul(up, c))];
      this.put(middle, across, high, [0, 0, 0, 0], SKY.stone, burning ? k : 0);
    }
  }
}

/** A shell's streak on its way from the gun that fired it, `u` of its fall gone. */
export function falling(from: V, foot: V, u: number): readonly [V, V] {
  const way = sub(from, foot);
  const long = hypot(...way);
  const to = mul(way, 1 / long);
  const s = long * (1 - clamp(u));
  return [along(foot, to, s), along(foot, to, min(long, s + 38 + 70 * u))];
}
