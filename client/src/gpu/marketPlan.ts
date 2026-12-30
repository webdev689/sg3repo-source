// Mesh, collision, decals and handoff share local coordinates. The front is at
// negative Z, the counter at zero and the staff area toward the service lane.
import type { V } from './raumPath.ts';

// Atlas slot and physical plot are independent of menu order and faction index.
export type ShopDesign = 'black' | 'convenience' | 'tailor' | 'atelier';
export const atelierPlot = 1;
export const pendantName = 'Atelier / Suspended shard';
export const atelierVendor = 'vendor-atelier';
export const shopWidth = 2.22;
export const shopDoor = -4.6;
export const shopDesk = 18.36;
export const shopLane = 3.29;
// Original scene order runs west to east, north to south.
export function counterLane(index: number) {
  return index === 0 ? -shopLane : shopLane;
}
export function shopPoint(index: number, x: number, y: number, z: number): V {
  const side = index < 2 ? -1 : 1;
  return [side * (shopDesk + z), y, counterLane(index) + side * x];
}
