// Words that the galaxy map, the briefing and a mission share.
import type { MissionKind } from '../../../shared/rooms/rally.ts';
import type { Perk } from '../../../shared/war/perks.ts';

/** What each kind of planet is called, by the chart's own word for its land. */
export const planetKinds = {
  frost: 'Ice',
  cinder: 'Volcanic',
  spore: 'Forest',
  ocean: 'Ocean',
  desert: 'Desert',
  crystal: 'Crystal',
  storm: 'Storm',
  gas: 'Gas giant',
  raum: 'Home',
} as const;

/** What a faction's planets send its squads, by the land they are: the planet, and what it is good for
 *  (`crates/mission/src/worlds.rs`). */
export const sent: Readonly<Record<Perk, readonly [from: string, what: string]>> = {
  spore: ['Forest planets', '1 more shared revive'],
  frost: ['Ice planets', 'Orbital support ready 10% sooner'],
  ocean: ['Ocean planets', '1 more Medpatch each'],
  desert: ['Desert planets', 'Transmat arrives 20% sooner'],
  cinder: ['Volcanic planets', '1 more frag each'],
  crystal: ['Crystal planets', 'Codex shows enemies to 90 m'],
  storm: ['Storm planets', '1 more use of each limited strike'],
};
export const missionNames: Readonly<Record<MissionKind, string>> = {
  open: 'Operation',
  hold: 'Defense',
  conquest: 'Conquest',
};
