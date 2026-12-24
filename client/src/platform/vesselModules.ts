// The vessel's modules, in the order of their bits in a commander's file. Each is basic until it is upgraded. The rules
// keep the same price (`crates/mission/src/profile.rs`).
export const MODULE_ALLOY = 8;

/** Each by its name, and the ordnance whose higher ranks its upgrade opens. */
export const modules = [
  { id: 'bays', name: 'Bays', opens: 'vehicles and equipment' },
  { id: 'drives', name: 'Drives', opens: 'supply drops' },
  { id: 'bridge', name: 'Bridge', opens: 'airstrikes and orbitals' },
] as const;

export const hasModule = (fitted: number, module: number): boolean => ((fitted >> module) & 1) === 1;

/** The tier each slot of the vessel's art is drawn at: 0 basic, 1 upgraded. */
export const tiersOf = (fitted = 0) => ({
  bays: fitted & 1,
  drives: (fitted >> 1) & 1,
  bridge: (fitted >> 2) & 1,
});
