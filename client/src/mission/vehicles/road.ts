// A road as the rules lay it (`vehicle/road.rs`): the same few waves, so a wheel drawn here stands where the rules put
// it. It runs toward -z, from the first relay to the second.
import type { RoadState } from '../../rules/vehicles.ts';

type Waves = RoadState['bends'];
/** Asked for every corner of every tile, so it makes nothing for the collector. */
function sum(waves: Waves, z: number) {
  let all = 0;
  for (let i = 0; i < waves.length; i++) {
    const wave = waves[i]!;
    all += wave[0] * Math.sin(z / wave[1] + wave[2]);
  }
  return all;
}
// [metres past the gate, lateral displacement, grade offset]. Mirrored in vehicle/road.rs.
const line = [
  [200, 0, 0],
  [340, -29, 2],
  [495, 28, 0],
  [600, 9, 3],
  [690, 16, 2],
  [800, -63, -13],
  [884, -41, -13],
  [988, 5, -17],
  [1130, -48, -15],
  [1260, 24, -16],
  [1390, 61, -9],
  [1500, 3, -17],
  [1620, -48, -16],
  [1750, 22, -12],
  [1850, 45, -8],
  [1970, -19, -13],
  [2110, 17, 0],
  [2210, 0, 1],
  [2300, -20, 0],
  [2410, 32, 0],
  [2530, -26, 1],
  [2670, 0, 0],
] as const;
export const distanceOn = (z: number) => -1400 - z;
const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
const band = (d: number, start: number, end: number, fade: number) =>
  smooth((d - start) / fade) * smooth((end - d) / fade);
export const roughAt = (z: number) => band(distanceOn(z), 708, 2110, 45);
export function wetAt(z: number) {
  const d = distanceOn(z);
  return band(d, 940, 1050, 12) + band(d, 1480, 1580, 12) + band(d, 1900, 1980, 12);
}
function bend(d: number, axis: 1 | 2) {
  let lo = 0,
    hi: number = line.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (line[mid]![0] < d) lo = mid + 1;
    else hi = mid;
  }
  const a = line[lo - 1],
    b = line[lo];
  if (!a || !b) return 0;
  return a[axis] + (b[axis] - a[axis]) * smooth((d - a[0]) / (b[0] - a[0]));
}
const ledge = (d: number) => smooth((d + 14) / 19) * smooth((4 - d) / 4);
export function jumpRise(z: number) {
  const d = distanceOn(z);
  return 2.45 * (ledge(d - 890) + ledge(d - 1630));
}
export const roadX = (road: RoadState, z: number) => sum(road.bends, z) + bend(distanceOn(z), 1);
export function roadY(road: RoadState, z: number) {
  return road.base + sum(road.hills, z) + bend(distanceOn(z), 2) + jumpRise(z);
}
export const roadYaw = (road: RoadState, z: number) => Math.atan2(roadX(road, z - 0.5) - roadX(road, z + 0.5), 1);
export function roadRidge(z: number) {
  const d = distanceOn(z);
  return band(d, 2160, 2700, 100) * (17 - 0.12 * bend(d, 1));
}
// Positive entries join on the right. The berm between the feeder and the main road
// conceals the car until it passes the rock. The room also uses it for line of fire.
export const junctions = [360, -600, 1170, -1762, 2120] as const;
function berm(road: RoadState, x: number, z: number) {
  const d = distanceOn(z);
  for (const entry of junctions) {
    const along = Math.abs(d - Math.abs(entry) + 37);
    if (along >= 11) continue;
    const lane = Math.sign(entry) * (x - roadX(road, z));
    return 5 * smooth(1 - along / 11) * smooth(1 - Math.abs(lane - 14) / 5);
  }
  return 0;
}
export function roadGround(road: RoadState, x: number, z: number) {
  const d = distanceOn(z),
    level = roadY(road, z) + berm(road, x, z);
  if (d < 708 || d >= 2700) return level;
  const across = Math.max(-26, Math.min(26, x - roadX(road, z)));
  if (d >= 2160) return level + 3.65 * band(d, 2160, 2700, 115) * smooth((across - 5) / 8);
  const bank = across * 0.055 * Math.sin(d / 26);
  const ruts = 0.072 * Math.sin(0.54 * d + across) * Math.sin(across * 1.7);
  const wall = 4.5 * smooth((Math.abs(across) - 10) / 16);
  return level + roughAt(z) * ((bank + ruts) * (1 - 0.8 * wetAt(z)) + wall);
}
