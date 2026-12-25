// The dust of a building coming down: a skirt that rolls out along the street from its foot, a pall that follows its
// roof to the ground and climbs after, and grit that streams off what is torn open. It hangs, thins, and drifts off.
import { lands, sunk } from '../operations/comingDown.ts';
import type { Floor } from './debris.ts';
import { type Brush, clamp, cos, exp, max, min, PI, rng, sin, sqrt, TONE, type V } from './kit.ts';

/** How long the dust of one is seen for. */
export const DUSTFALL = 7.5;

export interface Dustfall {
  /** The middle of its foot. */
  at: V;
  born: number;
  /** How wide, how high and how deep it stood, and how it is turned. */
  size: V;
  yaw: number;
  /** All the way down, or only torn open. */
  down: boolean;
  seed: number;
}
const { vapor, smoke } = TONE;
const pale: V = [0.47, 0.43, 0.38],
  chalk: V = [0.56, 0.5, 0.43];

export function drawDustfall(brush: Brush, ground: Floor, e: Dustfall, t: number): void {
  const [w, h, d] = e.size,
    [c, s] = [cos(e.yaw), sin(e.yaw)],
    r = rng(e.seed);
  /** A place in the building's own frame. */
  const on = (u: number, v: number): readonly [number, number] => [e.at[0] + u * c + v * s, e.at[2] - u * s + v * c];
  const girth = sqrt(w * d),
    /** The dust of a hut is a hut's, not a block's. */
    puff = clamp(0.3 + girth / 26, 0.42, 1),
    /** How far its roof has sunk, as the scene has it. */
    drop = sunk(t, h) ?? h,
    down = lands(h),
    drift = 0.35 * t;
  const tint = (k: number): V => (k > 0.78 ? chalk : k > 0.4 ? pale : k > 0.18 ? vapor : smoke);

  if (e.down) {
    // Along the ground, faster as the floors above press the air out from under them.
    const many = 40,
      since = t - 0.12,
      reach = (2.5 + 0.5 * girth) * (1 - exp(-since * 1.5)) + 0.25 * since,
      fade = clamp(since * 5) * clamp((DUSTFALL - 1.3 - t) * 0.3);
    for (let i = 0; i < many && since > 0; i++) {
      const a = ((i + r()) * 2 * PI) / many,
        [k, turn, high] = [r(), r() * 37, r()];
      const out = reach * (0.55 + 0.6 * k);
      const [x, z] = on(cos(a) * (w / 2 + out), sin(a) * (d / 2 + out));
      const big = puff * (1.1 + 1.5 * k) * (0.7 + 1.5 * (1 - exp(-since * 0.9)));
      const y = ground(x, z) + big * (0.74 + 0.3 * high) + 0.2 * since * high;
      brush.haze([x + drift, y, z + drift * 0.24], big * 1.35, big, tint(r()), 0.8 * fade, turn + t * 0.25);
    }
  }
  // Off its roof all the way down, and then up over where it stood.
  const top = e.down ? h - drop : h,
    after = max(0, t - (e.down ? down * 0.8 : 0.1)),
    life = e.down ? DUSTFALL : 4.4;
  for (let i = 0; i < (e.down ? 44 : 22); i++) {
    const [u, v, k, turn] = [(r() - 0.5) * w, (r() - 0.5) * d, r(), r() * 41];
    const starts = 0.05 + 0.5 * r() * (e.down ? down : 0.8),
      age = t - starts;
    if (age < 0) continue;
    const [x, z] = on(u * (1 + 0.05 * after), v * (1 + 0.05 * after));
    const climbs = (e.down ? 0.55 : 0.2) * min(h, 24) * k * (1 - exp(-after * 0.5));
    const y = e.at[1] + max(0, top * (e.down ? 0.25 + 0.75 * r() : 0.9 + 0.12 * r())) + climbs;
    const big = puff * (0.9 + 1.4 * k) * (0.6 + 0.12 * min(girth, 22) * (1 - exp(-age * 0.8)));
    const alpha = (e.down ? 0.74 : 0.6) * clamp(age * 3.5) * clamp((life - t) * 0.3);
    brush.haze([x + drift, y, z + drift * 0.24], big * 1.2, big, tint(r()), alpha, turn + t * 0.2);
  }
  // Grit streaming down its walls from where it broke.
  for (let i = 0; i < 26 && t < 3.4; i++) {
    const side = i % 4,
      [k, starts, turn] = [r() - 0.5, r() * 1.3, r() * 23],
      age = t - starts;
    if (age < 0) continue;
    const falls = 0.4 + 3.4 * age * age,
      from = e.down ? top : h;
    if (falls > from + 1) continue;
    const [x, z] = side < 2 ? on(k * w, (side - 0.5) * (d + 0.8)) : on((side - 2.5) * (w + 0.8), k * d);
    const big = 0.35 + 0.5 * age;
    brush.haze(
      [x, e.at[1] + from - falls, z],
      big,
      big * 2.1,
      i % 3 ? pale : chalk,
      0.55 * clamp(2.6 - age * 1.3),
      turn,
    );
  }
}
