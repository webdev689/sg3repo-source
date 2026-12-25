// The vehicle whose gun the player has, in the opening's chase and on a mission's own ground alike.
import { stageOf } from '../platform/introStage.ts';
import type { MissionState } from '../rules/mission.ts';
import type { SightsState } from '../rules/vehicles.ts';

export type Mount = SightsState & { readonly id: number };
type Riding = Pick<MissionState, 'step' | 'pursuit'> & {
  readonly conquest?: { readonly ride?: Mount | undefined } | undefined;
};

export function mountOf({ step, pursuit, conquest }: Riding): Mount | undefined {
  if (!pursuit) return conquest?.ride;
  return stageOf(step).mounted ? { ...pursuit, id: pursuit.ride } : undefined;
}
