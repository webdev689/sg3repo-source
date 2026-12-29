// A recruit's feet and facing at each fitted station. Its controls are built
// ahead of this mark, inside a rail, locker or table the deck already has.
import { BRIDGE_Z } from './vessel.ts';

export const watchStations = [
  { x: -2.75, z: 19.95, slot: 'bays', tier: 1, yaw: Math.PI },
  { x: 5.5, z: 12.7, slot: 'drives', tier: 1, yaw: Math.PI / 2 },
  { x: -2.26, z: BRIDGE_Z, slot: 'bridge', tier: 1, yaw: Math.PI / 2 },
  { x: 2.75, z: 19.95, slot: 'bays', tier: 2, yaw: Math.PI },
  { x: -4.75, z: 17, slot: 'drives', tier: 2, yaw: -Math.PI / 2 },
  { x: 2.26, z: BRIDGE_Z, slot: 'bridge', tier: 2, yaw: -Math.PI / 2 },
] as const;
