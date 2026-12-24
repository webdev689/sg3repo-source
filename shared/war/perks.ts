// What a faction's planets give the squads its commanders fly with. A planet gives what its land is good for while one
// faction has more than half of it, and each kind once, however many planets of it a faction has: so land is worth
// having, and a faction with twice as much is no stronger in the field.
import type { Foundry } from '../armory.ts';
import { PLANETS, type Terrain } from './galaxy.ts';
import { control, type War } from './war.ts';

/** The rules know each by its planet's terrain (`crates/mission/src/supplies.rs`). Nobody lands on a gas giant. */
export type Perk = Exclude<Terrain, 'gas'>;
export const PERKS: readonly Perk[] = ['spore', 'frost', 'ocean', 'desert', 'cinder', 'crystal', 'storm'];

/** What a squad with commanders of `factions` has: all that any of them brings. */
export function perksOf(war: Pick<War, 'held'>, factions: readonly (Foundry | null)[]): Perk[] {
  const theirs = new Set<Terrain>();
  for (const { id, terrain } of PLANETS.values()) {
    const { holder } = control(war, id);
    if (holder && holder !== 'Lattice' && factions.includes(holder)) theirs.add(terrain);
  }
  return PERKS.filter((perk) => theirs.has(perk));
}
