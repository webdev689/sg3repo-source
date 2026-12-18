// The survey's 18 s camera rail, from the convoy road across the impact trench to the opening in the starboard armour.
import { cl, max, min, mix, sm } from './kit.ts';

type Stop = [number, number, number, number, number, number, number];
const rail: readonly Stop[] = [
  // time, x,y,z, unwrapped yaw,pitch,vertical fov
  [0, -21.9, 1.32, -110, 0.025, 0.135, 0.96],
  [2.5, -20, 2.43, -111.2, 0.38, 0.085, 0.92],
  [5, -12, 4.1, -114.2, 0.91, -0.026, 0.86],
  [7, 4.2, 6.9, -117.7, 1.54, -0.1, 0.87],
  [9, 26, 12, -118, 2.65, -0.098, 0.92],
  [11, 52, 18, -111, 3.72, -0.073, 0.96],
  [13, 58, 18.4, -80, 4.01, -0.107, 0.93],
  [15, 42.7, 13.3, -55.8, 4.48, -0.166, 0.91],
  [16.8, 24.6, 9, -47.93, 4.632, -0.078, 0.89],
  [18, 11, 7.96, -47, 4.705, -0.04, 0.94],
];

/** The camera `t` seconds into the survey: where it is, its yaw unwrapped through the pan, its pitch and its vertical
 *  field of view, radians. */
export function survey(t: number): { x: number; y: number; z: number; yaw: number; pitch: number; fov: number } {
  t = max(0, min(18, t));
  let j = 0;
  while (j < rail.length - 2 && rail[j + 1]![0] < t) j++;
  const a = rail[max(0, j - 1)]!,
    b = rail[j]!,
    c = rail[j + 1]!,
    d = rail[min(rail.length - 1, j + 2)]!,
    span = c[0] - b[0];
  const u = cl((t - b[0]) / span),
    q = 1 - u;
  const [, x, y, z, yaw, pitch, fov] = b.map(
    (v, i) =>
      mix(v, c[i]!, sm(u)) +
      u * q * span * ((q * (c[i]! - a[i]!)) / (c[0] - a[0]) - (u * (d[i]! - b[i]!)) / (d[0] - b[0])),
  ) as Stop;
  return { x, y, z, yaw, pitch, fov };
}
