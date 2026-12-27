// The HUD and the mission's sound read the same state. Neither needs to load the other.
import type { ConquestState, HoldState, SortieState } from '../rules/operation.ts';

export interface MissionKinds {
  readonly hold?: HoldState | undefined;
  readonly sortie?: SortieState | undefined;
  readonly conquest?: ConquestState<unknown> | undefined;
}

/** The mission's own state, in the opening nothing. */
export const missionOf = ({ hold, sortie, conquest }: MissionKinds) => hold ?? sortie ?? conquest;
