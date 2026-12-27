// What stands on a town's lot besides its rooms and is in the way of a body or a round. The painters and the rules both
// read these places, as they read `cityCover.ts` for a city.
import type { Solid } from './breakable.ts';
import { carSize, type CarKind } from './cityPlan.ts';
import type { Lot } from './townPlan.ts';

const ends = [-1, 1] as const;

/** What is parked on a lot for vehicles. */
export const vehicleOn = ({ seed }: Lot): CarKind => (seed % 3 ? 'truck' : 'van');

/** The containers of a stack: two on the ground, and those of the next two that are still there. */
export const piled = ({ seed }: Lot) =>
  [-1.35, 1.35].flatMap((z, i) => [
    { x: 0, y: 0, z, seed: seed + i },
    ...((seed >> (i + 2)) % 3 ? [{ x: (seed % 5) * 0.16 - 0.3, y: 2.6, z, seed: seed + i + 7 }] : []),
  ]);

/** The cases of goods before a store. None is left before a front that is blown out. */
export const goods = ({ broken }: Lot) => [5, 3.3, -3.3, -5].slice(0, broken ? 2 : 4).map((x) => ({ x, z: 6.22 }));

/** The solids that a lot has besides its rooms, and all of them for one without rooms that is not a plain block. */
export function beside(lot: Lot): Solid[] {
  switch (lot.kind) {
    case 'stack':
      return piled(lot).map(({ x, y, z }) => [x, z, 12.1, 2.44, y, y + 2.6]);
    case 'truck': {
      const [w, h, d] = carSize[vehicleOn(lot)];
      return [[0, 0, w, d, 0, h]];
    }
    case 'tank':
      // A round thing stops a body as the square that shares its corners with it.
      return [
        [0, 0, 4.7, 4.7, 0, 6],
        [3.1, 2.6, 0.5, 0.5, 0, 1.3],
      ];
    case 'store':
      return goods(lot).map(({ x, z }) => [x, z, 1.68, 1.32, 0, 1.08]);
    case 'hall':
      return ends.map((s) => [s * 3.1, 11.2, 0.36, 0.36, 0, 3]);
    case 'tower':
      return ends.flatMap((s) =>
        ends.flatMap((t): Solid[] => [
          [s * 4.12, t * 4.12, 1.17, 1.17, 0, 0.7],
          [s * 4.03, t * 4.03, 0.46, 0.46, 0.7, 9.7],
        ]),
      );
    case 'cabin':
      return [[4.6, -1, 0.9, 1.6, 0, 1.4]];
    case 'solar':
      return [[6.4, -0.6, 0.6, 0.8, 0, 1.35]];
    case 'canopy':
    case 'cottage':
    case 'garden':
    case 'glasshouse':
    case 'scrap':
    case 'stall':
    case 'tent':
    case 'terrace':
    case 'workshop':
      return [];
  }
}
