// What shows the craft moving through empty space: the stars, fixed ways off at no distance, which only turning moves;
// and the dust, motes hung in a box about the camera that the craft flies through, each drawn as the streak it would
// leave in a sixtieth of a second at the craft's speed, so speed reads at a glance. Both the same every run.
import type { Palette, Rgb } from '../forge/palette.ts';
import { rampOf } from '../forge/palette.ts';
import type { Chase, Vec3 } from './chase.ts';
import { FARTHEST, type Flat } from './flat.ts';

const STARS = 1400;
/** The motes, the side of the box they fill about the camera (metres), and the farthest one is drawn. */
const MOTES = 260;
const BOX = 160;
const MOTE_FARTHEST = 80;
/** How long a mote's streak is, seconds of the craft's flight. */
const STREAK = 1 / 30;

/** The same numbers every run: a small generator (mulberry32). */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A star: its way off, unit, and its colour. */
export interface Star {
  readonly way: Vec3;
  readonly rgb: Rgb;
}

/** The stars, spread evenly over the sky: most a dim white, a few tinted, a very few bright. */
export function starsOf(palette: Palette): Star[] {
  const next = seeded(7);
  const [white, photon, ember, hazard] = ['void', 'photon', 'ember', 'hazard'].map((name) => rampOf(palette, name));
  return Array.from({ length: STARS }, () => {
    const z = next() * 2 - 1;
    const around = next() * 2 * Math.PI;
    const flat = Math.sqrt(1 - z * z);
    const tint = next();
    const ramp = tint < 0.08 ? photon : tint < 0.14 ? ember : tint < 0.18 ? hazard : white;
    const bright = next();
    const step = bright < 0.6 ? 7 : bright < 0.9 ? 10 : 13;
    return {
      way: [flat * Math.cos(around), flat * Math.sin(around), z] as const,
      rgb: ramp?.[step] ?? [255, 255, 255],
    };
  });
}

/** The motes' places in their box, metres from its corner. */
export function motesOf(): Vec3[] {
  const next = seeded(11);
  return Array.from({ length: MOTES }, () => [next() * BOX, next() * BOX, next() * BOX] as const);
}

/** `value` moved by whole boxes to within half a box of `about`. */
export const wrapped = (value: number, about: number) =>
  about + ((((value - about) % BOX) + BOX * 1.5) % BOX) - BOX / 2;

/** Draws the stars, and the motes about the craft's `place` streaked by its `velocity`, on `flat`, the motes nearest
 *  in `dust`'s first colour and farthest in its last. */
export function drawSky(
  flat: Flat,
  chase: Chase,
  stars: readonly Star[],
  motes: readonly Vec3[],
  place: Vec3,
  velocity: Vec3,
  dust: readonly Rgb[],
): void {
  for (const star of stars) {
    const seen = chase.toward(star.way);
    if (seen.depth > 0) flat.points.add(Math.floor(seen.x) + 0.5, Math.floor(seen.y) + 0.5, FARTHEST, star.rgb);
  }
  for (const mote of motes) {
    const near: Vec3 = [wrapped(mote[0], place[0]), wrapped(mote[1], place[1]), wrapped(mote[2], place[2])];
    const head = chase.seen(near);
    if (head.depth < 2 || head.depth > MOTE_FARTHEST) continue;
    const tail = chase.seen([
      near[0] + velocity[0] * STREAK,
      near[1] + velocity[1] * STREAK,
      near[2] + velocity[2] * STREAK,
    ]);
    if (tail.depth < 1) continue;
    const rgb = dust[Math.min(dust.length - 1, Math.floor((head.depth / MOTE_FARTHEST) * dust.length))] ?? [0, 0, 0];
    flat.line([head.x, head.y, head.depth], [tail.x, tail.y, tail.depth], rgb);
  }
}
