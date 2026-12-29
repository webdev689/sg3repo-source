// What the three levels of each module add to the hull, each designed for its own work. The bow is at
// x −8.6, the drives at +8.2; the belly at y −1.86 and the roof at +1.8.
import { cargoSill, freightRack, launchBay } from './bayPieces.ts';
import { galleries, commandGallery, sensorBanks } from './bridgePieces.ts';
import { radiator, coilRing, nacelles } from './drivePieces.ts';
import type { Kit } from './kit.ts';

/** One part of the ship that is built here: the module's slot and level it shows from. */
export interface Piece {
  readonly name: string;
  readonly slot: 'bays' | 'drives' | 'bridge' | 'fixed';
  readonly tier: 0 | 1 | 2 | 3;
  readonly zone?: string;
  readonly slide?: number;
  readonly draw: (kit: Kit) => void;
}

export const hullPieces: readonly Piece[] = [
  { name: 'Cargo skids', slot: 'bays', tier: 1, draw: cargoSill },
  { name: 'Launch bay', slot: 'bays', tier: 2, draw: launchBay },
  { name: 'Freight rack', slot: 'bays', tier: 3, draw: freightRack },
  { name: 'Radiators', slot: 'drives', tier: 1, draw: radiator },
  { name: 'Nacelles', slot: 'drives', tier: 2, draw: nacelles },
  { name: 'Coil ring', slot: 'drives', tier: 3, draw: coilRing },
  { name: 'Lookout galleries', slot: 'bridge', tier: 1, draw: galleries },
  { name: 'Sensor banks', slot: 'bridge', tier: 2, draw: sensorBanks },
  { name: 'Command gallery', slot: 'bridge', tier: 3, draw: commandGallery },
];
