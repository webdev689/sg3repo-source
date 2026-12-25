// The campaign's own run under the game: what a tick of it takes and says, and the chart let go of as it is made anew.
import type { MissionLink } from '../net/missionLink.ts';
import type { MissionAct, MissionInput } from '../rules/input.ts';
import type { Mission } from '../rules/mission.ts';
import type { Briefing } from './briefing.ts';
import type { CommanderSelect } from './commanderSelect.ts';
import type { GalaxyRoute } from './galaxyRoute.ts';
import type { FieldRun } from './menuState.ts';
import type { Shell } from './shell.ts';

interface Parts {
  readonly mission: Pick<Mission, 'tick' | 'fingerprint' | 'state' | 'events'>;
  readonly link: Pick<MissionLink, 'ticked'>;
}

/** The settings an act gives the run, if it is one that does. */
export const settingsIn = (act: MissionAct) => (typeof act === 'object' && 'options' in act ? act.options : undefined);

/** Steps the campaign's run a tick with what the player `asked`, as its room will, and tells the room of it. `away` on
 *  a mission it waits, hearing only of the settings, and its state, which is long to write out, is not read. `owed`, it
 *  is first brought on from the title, where a room lost and joined again left it. */
export function campaignTick({ mission, link }: Parts, asked: MissionInput, away: boolean, owed: boolean) {
  const heard = away ? { acts: (asked.acts ?? []).filter(settingsIn) } : asked,
    input: MissionInput = owed ? { ...heard, acts: ['begin', ...(heard.acts ?? [])] } : heard;
  mission.tick(input);
  link.ticked(input, mission.fingerprint());
  return { run: away ? null : mission.state(), events: mission.events() };
}

/** Shows the campaign, which waited at `back`, to a player who comes off a mission. One who left to switch commander
 *  does that at its title. Whether the campaign is still `owed` its way on from there: not where they are to stay. */
export function leftMission(shell: Pick<Shell, 'made' | 'act' | 'switching'>, back: FieldRun, owed: boolean): boolean {
  const { switching } = shell;
  shell.made(back, [{ kind: 'scene', step: back.step, prev: 'meeting' }]);
  // At the title already, it has opened the commander screen, and there is nothing more to ask.
  if (shell.switching) shell.act({ title: true });
  return owed && !switching;
}

/** Lets go of the chart as the run is made anew. The mission locked in at it was a commander's choice: it goes with
 *  them, and stays where the same one only lost the room. */
export function leaveChart(
  chart: Pick<GalaxyRoute, 'stop'>,
  briefing: Pick<Briefing, 'unlock'>,
  { next }: Pick<CommanderSelect, 'next'>,
): void {
  if (next) briefing.unlock();
  chart.stop();
}
