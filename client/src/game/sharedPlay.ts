// A mission its room runs, as a page plays it. With a Company it goes on whatever one player does, so the pause menu
// only takes the player's hands off their soldier; for one who is on it alone it waits. Only leaving is leaving.
import { type Start, toldOf } from '../../../shared/rooms/rally.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { SharedMission } from '../rules/company.ts';
import type { MissionFile } from '../rules/mission.ts';
import { ActQueue } from './actQueue.ts';
import type { Play } from './deployment.ts';

/** The most of the room's ticks a page may be behind by and still tell what happens in them: one brought back to a
 *  mission that went on without it runs through minutes of it in a moment. */
const TOLD_MOST = 30;

type Link = Pick<SquadLink, 'lands' | 'tick' | 'pauses'>;

/** The player's own file, with what their soldier went down with. The room is told who goes down, and not a commander's
 *  name, vessel, colors or bank, which the pause menu and the sky show. */
function filed(file: MissionFile | null, down: MissionFile): MissionFile {
  if (!file) return down;
  const { starter, armory, haul } = down,
    bank = file.haul?.bank;
  return { ...file, starter, ...(armory && { armory }), ...(haul && { haul: { ...haul, ...(bank && { bank }) } }) };
}

/** The mission the room began, played on `rules` for the commander at `seat`, whose own `file` is. */
export function together(link: Link, rules: SharedMission, start: Start, seat: number, file: MissionFile | null): Play {
  const alone = start.names.length === 1;
  const asked = new ActQueue();
  let menu = false;
  return {
    members: start.soldiers.map(toldOf),
    company: { seat, names: start.names, owners: start.soldiers.map((soldier) => soldier.seat) },
    land(ground) {
      link.lands(rules, ground);
      return start.seed;
    },
    tick({ acts = [], ...held }) {
      for (const act of acts)
        if (act === 'pause') menu = !menu;
        else asked.add(act);
      if (alone) link.pauses(menu);
      // What is asked of a mission that waits is done once it goes on.
      if (alone && menu) return;
      const rest = asked.take();
      link.tick(menu ? { acts: rest } : { ...held, acts: rest });
    },
    events() {
      const told = rules.events();
      return rules.behind() > TOLD_MOST ? [] : told;
    },
    state() {
      const state = rules.state()!;
      return { ...state, profile: filed(file, state.profile), paused: menu };
    },
  };
}
