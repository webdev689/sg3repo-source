// A find keeps its original source even if the soldier swaps, splits or dismantles the item inside.
import type { FoundThing } from '../rules/operation.ts';

export function oreState(find: FoundThing) {
  if (find.ore) return find.ore;
  // Before ore was recorded a cabinet also said "alloy". Never turn furniture into a deposit.
  if (find.kind === 'alloy' && !find.container) return find.taken !== null || find.item ? 'broken' : 'intact';
  return undefined;
}

/** The physical container for an exposed find or the cargo left at a broken deposit. */
export function parcel(find: FoundThing) {
  if (find.container) return find.container;
  return (find.item?.kind ?? find.kind) === 'weapon' ? 'weapon case' : 'satchel';
}
