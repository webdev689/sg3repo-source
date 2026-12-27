// Shared by mission audio, the wrist and game controls. Reading the active mode needs no renderer.
import type { ConquestState, HoldState, SortieState } from './operation.ts';

export interface Kinds {
  readonly hold?: HoldState | undefined;
  readonly sortie?: SortieState | undefined;
  readonly conquest?: ConquestState<unknown> | undefined;
}
/** The mission's own state, in the opening nothing. */
export const missionOf = ({ hold, sortie, conquest }: Kinds) => hold ?? sortie ?? conquest;
