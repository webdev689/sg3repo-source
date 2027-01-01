// The vessel's modules, in the order of their levels in a commander's file, two bits each. Each is basic until its
// first level is bought, and its levels are bought in order. The rules hold the same prices
// (`crates/mission/src/refit.rs`).
export const LEVELS = ['I', 'II', 'III'] as const;
/** What each level costs, Alloy. */
export { LEVEL_ALLOY } from '../../../shared/modulePrices.ts';

/** Each by its name, the ordnance whose higher ranks it opens, and what each of its levels adds to the ship. */
export const modules = [
  {
    id: 'bays',
    name: 'Bays',
    opens: 'vehicles and equipment',
    adds: [
      'A cargo bay with skids, a port hoist and controls at the rail.',
      'A launch bay with drop pods and a control station for the starboard loading arm.',
      'A freight rack and crane, hangar stores and transfer lights at both lifts.',
    ],
  },
  {
    id: 'drives',
    name: 'Drives',
    opens: 'supply drops',
    adds: [
      'Twin engines with cooling fins, a second coupling and a pressure station.',
      'Two outboard engines and a rotor bench beside the Operations screen.',
      'A ring of coils around the drive and coolant lines over both couplings.',
    ],
  },
  {
    id: 'bridge',
    name: 'Bridge',
    opens: 'airstrikes and heavy orbital support',
    adds: [
      'A raised tower with lookout galleries and plotting keys at the chart.',
      'Recessed sensor banks and a spectrum console at the chart.',
      'An armored command gallery and two readouts overlooking the chart.',
    ],
  },
] as const;

export type ModuleId = (typeof modules)[number]['id'];
/** What a window on the vessel looks at: all of it, or one of its modules. */
export type ShipPart = 'ship' | ModuleId;

/** The level each module is at, 0 while it is basic, in the order of `modules`. */
export const levelsOf = (fitted = 0): readonly number[] => modules.map((_module, index) => (fitted >> (2 * index)) & 3);

/** `fitted` with `module` at `level`. */
export const withLevel = (fitted: number, module: number, level: number): number =>
  (fitted & ~(3 << (2 * module))) | (level << (2 * module));

/** The tier each slot of the vessel's art is drawn at. */
export const tiersOf = (fitted = 0): Readonly<Record<ModuleId, number>> => {
  const [bays = 0, drives = 0, bridge = 0] = levelsOf(fitted);
  return { bays, drives, bridge };
};
