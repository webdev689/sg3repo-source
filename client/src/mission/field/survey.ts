// A continuous 18 s dive from above Raum's air corridor. The wide shot looks across the entire
// fight before dropping past the aqueduct, crossing the road and finding the starboard breach.
import { cl, max, min, mix, sm } from './kit.ts';

type Stop = [number, number, number, number, number, number, number];
const rail: readonly Stop[] = [
  // time, x,y,z, unwrapped yaw,pitch,vertical fov
  [0, -161, 282, 110, 0.42, -0.638, 1.025],
  [3, -132, 198, -10, 0.565, -0.677, 0.98],
  [5, -108, 125, -94, 0.94, -0.74, 0.92],
  [7, -71, 51, -165, 1.3, -0.57, 0.87],
  [8.7, -32, 11.6, -178, 1.43, -0.262, 0.827],
  [10, -3, 5.8, -173, 1.966, -0.116, 0.91],
  [11.8, 36, 11.9, -151, 3.44, -0.065, 0.938],
  [13.4, 51, 18.9, -98, 3.96, -0.09, 0.94],
  [15, 42.7, 13.3, -55.8, 4.48, -0.166, 0.91],
  [16.8, 24.6, 9, -47.93, 4.632, -0.078, 0.89],
  [18, 11, 7.96, -47, 4.705, -0.04, 0.94],
];
/** Reduced motion holds four views on the same rail while the action keeps moving. */
export const surveyTime = (age: number, steady: boolean) =>
  steady ? [0.9, 5, 11.4, 15][min(3, Math.floor(age / 4.5))]! : age;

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
