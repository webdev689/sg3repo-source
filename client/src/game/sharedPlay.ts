// A mission a room runs, as a page plays it. A Company's goes on whatever one player does, so the pause menu only takes
// the player's hands off their soldier, and only leaving is leaving. One who is on it alone stops it: the room takes no
// tick without them.
import { fieldStyleOf } from '../../../shared/commanders.ts';
import { type Start, toldOf } from '../../../shared/rooms/rally.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { SharedMission } from '../rules/company.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { Play } from './deployment.ts';

type Link = Pick<SquadLink, 'lands' | 'tick'> & Partial<Pick<SquadLink, 'rally'>>;

/** The player's own file, with what their soldier went down with. The room is told who goes down, and not a commander's
 *  name, vessel, colors or bank, which the pause menu and the sky show. */
function filed(file: MissionFile | null, down: MissionFile): MissionFile {
  if (!file) return down;
  // An intro save can still wear the relay pack. Only the current soldier's pickup fits a field pack.
  const { boostPack, ...owner } = file;
  void boostPack;
  const { starter, armory, haul } = down,
    bank = file.haul?.bank;
  return {
    ...owner,
    starter,
    ...(down.boostPack && { boostPack: true }),
    ...(armory && { armory }),
    ...(haul && { haul: { ...haul, ...(bank && { bank }) } }),
  };
}

/** The mission the room began, played on `rules` for the commander at `seat`, whose own `file` is. */
export function together(link: Link, rules: SharedMission, start: Start, seat: number, file: MissionFile | null): Play {
  const relief = start.soldiers.flatMap((soldier, slot) => (soldier.relief ? [slot] : []));
  // A guest taking or returning a reserve seat replaces names, tags and badges together.
  let roster = start;
  function latest() {
    const current = link.rally?.start;
    if (current && start.receipt && current.receipt === start.receipt) roster = current;
    return roster;
  }
  let menu = false,
    begun = false;
  return {
    director: rules.director,
    members: start.soldiers.map(toldOf),
    start,
    sent: start.planned,
    company: {
      seat,
      ...(start.reserveFrom !== undefined && seat >= start.reserveFrom && { borrowed: true }),
      ...(relief.length && {
        relief,
        airRoster: start.soldiers.map(({ seat, relief: pilot }) =>
          pilot
            ? {
                id: pilot.id,
                name: pilot.name,
                ...(pilot.tag && { tag: pilot.tag }),
                reserve: start.reserveFrom !== undefined && seat >= start.reserveFrom,
                style: fieldStyleOf(pilot.tactics),
                level: pilot.level,
              }
            : null,
        ),
      }),
      owners: start.soldiers.map((soldier) => soldier.seat),
      get names() {
        return latest().names;
      },
      get tags() {
        return latest().tags;
      },
      get badges() {
        return latest().badges;
      },
      level: start.planned.level,
    },
    land(ground) {
      link.lands(rules, ground);
      return start.seed;
    },
    tick({ acts = [], ...held }) {
      for (const act of acts) if (act === 'pause') menu = !menu;
      const rest = acts.filter((act) => act !== 'pause');
      if (menu && !rest.length && start.names.length === 1) return;
      link.tick(menu ? { acts: rest } : { ...held, acts: rest });
    },
    /** That the mission began is told once: a page whose run is begun again keeps its pause menu open. */
    events() {
      const told = rules.events().filter(({ kind }) => kind !== 'scene' || !begun);
      begun ||= told.some(({ kind }) => kind === 'scene');
      return told;
    },
    behind: () => rules.behind() > 0,
    state() {
      const state = rules.state()!;
      return { ...state, profile: filed(file, state.profile), paused: menu };
    },
  };
}
