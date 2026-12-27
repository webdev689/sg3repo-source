// All three shops use the same counter-local coordinates. The front is at
// negative Z, the counter at zero and the staff area toward the service lane.
import type { V } from './raumPath.ts';

export const shopWidth = 2.22;
export const shopDoor = -4.6;
export const shopDesk = 18.36;
export const shopLane = 3.29;
// The east side has one shop with a north sorting floor and a south desk.
export function counterLane(index: number) {
  return index === 0 ? -shopLane : shopLane;
}
export function shopPoint(index: number, x: number, y: number, z: number): V {
  const side = index < 2 ? -1 : 1;
  return [side * (shopDesk + z), y, counterLane(index) + side * x];
}
