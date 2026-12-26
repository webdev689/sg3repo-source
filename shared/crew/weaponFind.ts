// The weapon a commander's crew brings home from a mission they won: Sol Court Recruits v2's roll and odds. It is of
// their own foundry, and the commander and the mission alone decide it, so no one's roll takes from another's.
import { gunRecord, perkPool } from './marketWeapon.ts';
import { roll } from './recruitIdentity.ts';
import { type Roster, standardRoll, storeGun } from './recruitRoster.ts';

/** Out of 100, from Easy to Grim: the roll below which a find is Common, Uncommon, Rare, Legendary, then Isotope. */
export const findOdds = [
  [45, 78, 95, 99, 100],
  [30, 67, 91, 98, 100],
  [19, 52, 83, 96, 100],
  [10, 36, 71, 93, 100],
  [4, 21, 55, 87, 100],
] as const;
/** The frames a find may be: every one but the handguns. */
export const findFrames = 8;

/** Roll the actual weapon once, before deployment. The inspect panel and debrief use the same record. */
export function rollFind(
  crew: Pick<Roster, 'seed' | 'commander' | 'faction'>,
  id: string,
  level: number,
  used: readonly number[] = [],
) {
  const { seed, commander, faction } = crew;
  if (!faction) throw Error('Choose a faction before arming a crew.');
  const chance = (what: string) => roll(seed, commander, id, 'weapon', what);
  const odds = findOdds[level] ?? findOdds[0];
  const value = chance('rarity') * 100;
  const rarity = odds.findIndex((ceiling) => value < ceiling);
  const pool = perkPool(faction, rarity);
  const perks: string[] = [];
  while (perks.length < rarity) {
    const open = pool.perks.filter((one) => !perks.includes(one) && !(pool.single(one) && perks.some(pool.single)));
    perks.push(open[Math.floor(chance(`perk ${perks.length}`) * open.length)]!);
  }
  const frames = Array.from({ length: findFrames }, (_none, index) => index).filter((index) => !used.includes(index));
  const variant = frames[Math.floor(chance('frame') * frames.length)]!;
  const weapon = gunRecord({
    ...standardRoll(),
    id,
    f: faction,
    rarity,
    perks,
    type: variant,
    lost: false,
    history: [],
    standard: false,
    owner: commander,
  });
  if (!weapon) throw Error('Weapon roll did not resolve.');
  return { variant, tier: rarity, weapon, perks };
}

/** A debrief already queued before cargo was introduced. Never overwrite somebody else's gear. */
export function storeFind(crew: Roster, { id, place }: { id: string; place: string }, level: number) {
  const { variant, tier, perks } = rollFind(crew, id, level);
  storeGun(crew, variant, `Recovered on ${place}.`, { found: { rarity: tier, perks } });
  return { variant, tier };
}
