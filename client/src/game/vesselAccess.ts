import { stageOf } from '../platform/introStage.ts';
import type { MissionState } from '../rules/mission.ts';

/** The mission sets access to the ship. A scripted visit may display the glass without giving control. */
export function vesselAccess(run: Pick<MissionState, 'step' | 'profile'>) {
  const screen = stageOf(run.step).screen;
  if (screen === 'hub' && run.profile.cleared && !run.profile.practice) return 'command';
  return screen === 'debrief' || screen === 'hub' ? 'view' : null;
}

/** The commander's run, while they stand on the deck of a vessel in service. */
export const commandDeck = <T extends MissionState>(run: T | null | undefined) =>
  run && !run.dead && vesselAccess(run) === 'command' ? run : null;

/** Whether the commander can go down to Sol Court, which is on Raum, from the deck of a vessel at `planet`. */
export const courtAccess = (run: Pick<MissionState, 'step' | 'profile'>, planet: string) =>
  vesselAccess(run) === 'command' && planet === 'Raum';
