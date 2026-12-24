// A road as the rules lay it (`vehicle/road.rs`): the same few waves, so a wheel drawn here stands where the rules put
// it. It runs toward -z, level from one shoulder to the other.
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
const slope = (waves: Waves, z: number) =>
  waves.reduce((all, [high, long, at]) => all + (high / long) * Math.cos(z / long + at), 0);

/** Where the middle of the road is at `z`, how high it lies there, and the heading along it. */
export const roadX = (road: RoadState, z: number) => sum(road.bends, z);
export const roadY = (road: RoadState, z: number) => road.base + sum(road.hills, z);
export const roadYaw = (road: RoadState, z: number) => Math.atan2(-slope(road.bends, z), 1);
