// What a mission pays, by its difficulty from Easy to Grim. The ground's makers lay what there is to find,
// the mission's room works out the Credits, and the page tells both.

const credits = [80, 100, 140, 200, 320] as const;
const alloy = [8, 10, 16, 22, 24] as const;
/** How much lies in one place, and how many places the ground has for Shards. The rules leave them at one of the two on
 *  one mission in four (`spoils.rs`). */
export const pile = { alloy: 2, shards: 10, weapon: 1 } as const;
const hidden = 2;

export type FindKind = keyof typeof pile;
/** Something lying on a mission's ground to take home: the squad's, but for a weapon case, which has one for each
 *  commander (`weaponFind.ts`). */
export interface Find {
  readonly kind: FindKind;
  readonly count: number;
  readonly x: number;
  readonly z: number;
}

/** How many places on a mission's ground hold each. */
export const findsAt = (level: number): Record<FindKind, number> => ({
  alloy: (alloy[level] ?? 0) / pile.alloy,
  shards: hidden,
  weapon: 1,
});

/** What each player is paid: the mission's Credits once somebody is out with its work done, and a quarter of them once
 *  its work is done and nobody is. */
export function creditsFor(level: number, { primary, won }: { readonly primary: boolean; readonly won: boolean }) {
  return primary ? (credits[level] ?? 0) / (won ? 1 : 4) : 0;
}
