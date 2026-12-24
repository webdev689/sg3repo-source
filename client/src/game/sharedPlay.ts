// A mission a Company shares, as its page plays it: the run goes on in the Company's room whatever one player does, so
// the pause menu only takes the player's hands off their soldier, and only leaving is leaving.
import { type Start, toldOf } from '../../../shared/rooms/rally.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { SharedMission } from '../rules/company.ts';
import type { Play } from './deployment.ts';

/** The most of the room's ticks a page may be behind by and still tell what happens in them: one brought back to a
 *  mission that went on without it runs through minutes of it in a moment. */
const TOLD_MOST = 30;

type Link = Pick<SquadLink, 'lands' | 'tick'>;

/** The mission the room began, played on `rules` for the commander at `seat`. */
export function together(link: Link, rules: SharedMission, start: Start, seat: number): Play {
  let menu = false;
  return {
    members: start.soldiers.map(toldOf),
    company: { seat, names: start.names, owners: start.soldiers.map((soldier) => soldier.seat) },
    land(ground) {
      link.lands(rules, ground);
      return start.seed;
    },
    tick({ acts = [], ...held }) {
      for (const act of acts) if (act === 'pause') menu = !menu;
      const rest = acts.filter((act) => act !== 'pause');
      link.tick(menu ? { acts: rest } : { ...held, acts: rest });
    },
    events() {
      const told = rules.events();
      return rules.behind() > TOLD_MOST ? [] : told;
    },
    state: () => ({ ...rules.state()!, paused: menu }),
  };
}
