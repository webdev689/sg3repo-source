// The vessel's modules, in the order of their levels in a commander's file, two bits each. Each is basic until its
// first level is bought, and its levels are bought in order. The rules hold the same prices
// (`crates/mission/src/refit.rs`).
export const LEVELS = ['I', 'II', 'III'] as const;
/** What each level costs, Alloy. */
export const LEVEL_ALLOY = [60, 150, 300] as const;

/** Each by its name, the ordnance whose higher ranks it opens, and what each of its levels adds to the ship. */
export const modules = [
  {
    id: 'bays',
    name: 'Bays',
    opens: 'vehicles and equipment',
    adds: [
      'A cargo bay under the hull, and a hoist over the port lift.',
      'A launch bay with drop pods toward the bow, and a loading arm over the starboard lift.',
      'A freight rack and its crane toward the drives, and stores racks in the hangar.',
    ],
  },
  {
    id: 'drives',
    name: 'Drives',
    opens: 'supply drops',
    adds: [
      'A larger twin drive, and a second drive coupling in Operations.',
      'A long engine on a pylon each side of the main drive.',
      'A ring of coils around the drive coupling.',
    ],
  },
  {
    id: 'bridge',
    name: 'Bridge',
    opens: 'airstrikes and heavy orbital support',
    adds: [
      'A raised command tower.',
      'A sensor dish and panel arrays toward the bow.',
      'A flag deck on the command tower.',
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
