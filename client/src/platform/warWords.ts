// Words of the war that the galaxy map and the briefing share.
import type { MissionKind } from '../../../shared/rooms/rally.ts';
import type { Perk } from '../../../shared/war/perks.ts';

/** What a faction's planets send its squads, by the land they are: the planet, and what it is good for
 *  (`crates/mission/src/supplies.rs`). */
export const sent: Readonly<Record<Perk, readonly [from: string, what: string]>> = {
  spore: ['Spore worlds', '1 more shared revive'],
  frost: ['Frost worlds', 'Orbital support 10% sooner'],
  ocean: ['Ocean worlds', '1 more Medpatch each'],
  desert: ['Desert worlds', 'Transmat 20% sooner'],
  cinder: ['Cinder worlds', '1 more frag each'],
  crystal: ['Crystal worlds', 'Map shows enemies to 90 m'],
  storm: ['Storm worlds', '1 more of each strike that runs out'],
};
export const missionNames: Readonly<Record<MissionKind, string>> = {
  open: 'Open country',
  hold: 'Walled place',
  conquest: 'Conquest',
};
