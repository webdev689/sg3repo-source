import { stageOf } from '../platform/introStage.ts';
import type { MissionState } from '../rules/mission.ts';

/** The mission sets access to the ship. A scripted visit may display the glass without giving control. */
export function vesselAccess(run: Pick<MissionState, 'step' | 'profile'>) {
  const screen = stageOf(run.step).screen;
  if (screen === 'hub' && run.profile.cleared && !run.profile.practice) return 'command';
  return screen === 'debrief' || screen === 'hub' ? 'view' : null;
}
