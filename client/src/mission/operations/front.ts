// Where the weather is: the wind a planet's land has, the fronts that come over it on the mission's clock, and their
// lightning. What is drawn of them, and what is heard, both go by this.
import type { Point } from '../render/g.ts';
import { sm, tau } from '../field/kit.ts';
import { random, type XZ } from './land.ts';

/** The way the wind blows, a metre of it. */
export function windAt(seed: number): { x: number; z: number } {
  const heading = (((seed * 137) % 359) / 359) * tau;
  return { x: Math.cos(heading), z: Math.sin(heading) };
}

/** The two horizontal components are the prevailing wind. The phase is a function
 * of the mission clock. Keep the field independent of camera location and view. */
export function stormWave(seed: number, time: number): Point {
  const { x, z } = windAt(seed);
  return [x, z, (seed % 289) * 0.133 + time * 0.055];
}

/** Match stormAt in the WebGPU mission shader. A band travels about 16 m/s.
 * The transverse fold breaks its straight edge into separate tongues of cloud. */
export function weatherAt([u, v, phase]: Point, x: number, z: number): number {
  const crosswind = (u * z - v * x) * 0.0083;
  const angle = phase - (u * x + v * z) * 0.0035 + 0.19 * Math.sin(crosswind + phase * 0.5);
  const strength = 0.5 + 0.5 * Math.sin(angle);
  return 0.16 * strength + 0.84 * sm((strength - 0.29) / 0.47);
}

/** How much faster a storm planet's lightning comes: one flash in 7 to 12 seconds. */
export const galeRate = 2.5;
/** One broad pulse per weather interval. Only rain-bearing clouds can illuminate. */
export const sheetLight = (seed: number, time: number) => flash(seed, time).light;
/** How bright the flash is now, and which it is. */
export function flash(seed: number, time: number) {
  const period = 18.5 + (seed % 11) * 0.89;
  const t = time + (seed % 107) * 0.37;
  const since = (t % period) - period / 2;
  return { light: 1 - sm(Math.abs(since) / 0.62), count: Math.floor(t / period), since };
}

/** The start of a visible bolt above the observer's patch of land. Thunder comes from this same point.
 *  The renderer continues this random sequence when drawing the forks. */
export function boltAt(seed: number, count: number, eye: XZ) {
  const next = random(count * 7919 + seed),
    near = (at: number) => Math.round(at / 400) * 400,
    heading = next() * tau,
    out = 230 + 170 * next();
  return { x: near(eye.x) + Math.cos(heading) * out, z: near(eye.z) + Math.sin(heading) * out, height: 240, next };
}
