// A road as the rules lay it (`vehicle/road.rs`): the same few waves, so a wheel drawn here stands where the rules put
// it. It runs toward -z, level from one shoulder to the other.
import type { RoadState } from '../../rules/vehicles.ts';

type Waves = RoadState['bends'];
const sum = (waves: Waves, z: number) =>
  waves.reduce((all, [high, long, at]) => all + high * Math.sin(z / long + at), 0);
const slope = (waves: Waves, z: number) =>
  waves.reduce((all, [high, long, at]) => all + (high / long) * Math.cos(z / long + at), 0);

/** Where the middle of the road is at `z`, how high it lies there, and the heading along it. */
export const roadX = (road: RoadState, z: number) => sum(road.bends, z);
export const roadY = (road: RoadState, z: number) => road.base + sum(road.hills, z);
export const roadYaw = (road: RoadState, z: number) => Math.atan2(-slope(road.bends, z), 1);
