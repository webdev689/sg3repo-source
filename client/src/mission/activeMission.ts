// The HUD, controls and mission music include indoor shifts in the active operation.
import type { ExpeditionState } from '../rules/operation.ts';
import { missionOf as outdoor, type Kinds } from '../rules/missionOf.ts';

export type MissionKinds = Kinds & { readonly expedition?: ExpeditionState | undefined };
export const missionOf = (run: MissionKinds) => run.expedition ?? outdoor(run);
