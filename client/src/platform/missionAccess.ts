import { stageOf } from './introStage.ts';
import type { Paused } from './messages.ts';

// The HUD and the live Company menu use the same reading. Round up so the last tick never says zero.
export const RETURN_LABEL = 'Return to mission area';
export const returnReading = (left: number) =>
  (left <= 3 ? (Math.ceil(left * 10) / 10).toFixed(1) : Math.ceil(left)) + ' s';

// Combat controls are available in The Hollow Orbit as well as a Starfarer deployment.
export function inMission(step: string, practice = false, drill = false): boolean {
  return !practice && !drill && stageOf(step).field;
}

// Only a field deployment can opt in. A combat step, a roster in storage or a
// cleared save on its own never changes who is playing the opening mission.
export type Deployment = { readonly context?: 'deployment' };
type Mode = Partial<Pick<Paused, 'practice' | 'drill'>>;
type Location = Pick<Paused, 'step' | 'context'> & Mode;

export function pauseContext(run: Location, mode: Mode = run): NonNullable<Paused['context']> {
  if (mode.practice || mode.drill) return 'intro';
  if (run.context === 'city' || run.context === 'vessel') return run.context;
  if (run.context === 'deployment' && inMission(run.step)) return 'deployment';
  return 'intro';
}

/** Choose once on entry. Emptying the container does not turn a search into the full pause menu. */
export function fieldLoot(run: Paused): boolean {
  return (
    !!run.cargo?.source?.items.length &&
    pauseContext(run) === 'deployment' &&
    !run.terminal &&
    !run.openSocial &&
    !run.rescue &&
    !run.focus &&
    !run.inspectBuffs
  );
}

/** Whether the debrief's film is over, which leaves the run paused on it until the player boards. */
export function debriefed({ step, age }: { readonly step: string; readonly age: number }): boolean {
  const { screen, film = 0 } = stageOf(step);
  return screen === 'debrief' && age >= film;
}

type Met = { readonly step: string; readonly age: number; readonly dead: boolean; readonly paused: boolean } & {
  readonly profile: { readonly cleared: boolean; readonly practice?: boolean; readonly save: string };
};

/** Where a commander who asks to board stands: `aboard` already, or with the meeting before it `met` and its film over.
 *  Null where there is no vessel to board. */
export function boardingFrom(run: Met | null): 'aboard' | 'met' | null {
  if (!run?.profile.cleared || run.profile.practice || run.dead) return null;
  if (stageOf(run.step).screen === 'hub') return 'aboard';
  return debriefed(run) && run.paused && stageOf(run.profile.save).screen === 'hub' ? 'met' : null;
}
