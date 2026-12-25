// What the second and third levels of each module add to the hull, each designed for its own work. The bow is at
// x −8.6, the drives at +8.2; the belly at y −1.86 and the roof at +1.8.
import { freightRack, launchBay } from './bayPieces.ts';
import { flagDeck, sensorArray } from './bridgePieces.ts';
import { coilRing, nacelles } from './drivePieces.ts';
import type { Kit } from './kit.ts';

/** One part of the ship that is built here: the module's slot and level it shows from. */
export interface Piece {
  readonly name: string;
  readonly slot: 'bays' | 'drives' | 'bridge';
  readonly tier: 1 | 2 | 3;
  readonly draw: (kit: Kit) => void;
}

export const hullPieces: readonly Piece[] = [
  { name: 'Launch bay', slot: 'bays', tier: 2, draw: launchBay },
  { name: 'Freight rack', slot: 'bays', tier: 3, draw: freightRack },
  { name: 'Nacelles', slot: 'drives', tier: 2, draw: nacelles },
  { name: 'Coil ring', slot: 'drives', tier: 3, draw: coilRing },
  { name: 'Sensor array', slot: 'bridge', tier: 2, draw: sensorArray },
  { name: 'Flag deck', slot: 'bridge', tier: 3, draw: flagDeck },
];
