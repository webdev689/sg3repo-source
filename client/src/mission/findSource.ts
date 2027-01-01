// A find keeps its original source even if the soldier swaps, splits or dismantles the item inside.
import type { FoundThing } from '../rules/operation.ts';
import type { CargoSlot } from '../../../shared/cargo.ts';
import { type MissionKinds, missionOf } from './activeMission.ts';

/** A search stays tied to the soldier's actual offer. The closest visible object
 * can be on another floor, or a casualty or objective can take priority. */
export function openFind(run: MissionKinds) {
  const mission = missionOf(run);
  const state = mission?.cargo;
  if (
    !mission ||
    mission.outcome ||
    mission.use?.does !== 'take' ||
    !state?.source?.items.length ||
    state.index === undefined
  )
    return;
  const spot = mission.finds[state.index];
  return spot?.target && spot.taken === null ? state : undefined;
}

/** Presentation only. The room owns search time and the contents of both grids. */
export interface LootStatus {
  readonly progress?: number;
  readonly packed?: readonly CargoSlot[];
  readonly blocked?: boolean;
}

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
