// The HUD and the mission's sound read the same state. Neither needs to load the other.
import type { ConquestState, ExpeditionState, HoldState, SortieState } from '../rules/operation.ts';

export interface MissionKinds {
  readonly expedition?: ExpeditionState | undefined;
  readonly hold?: HoldState | undefined;
  readonly sortie?: SortieState | undefined;
  readonly conquest?: ConquestState<unknown> | undefined;
}

/** The mission's own state, in the opening nothing. */
export const missionOf = ({ hold, sortie, conquest, expedition }: MissionKinds) =>
  hold ?? sortie ?? conquest ?? expedition;
