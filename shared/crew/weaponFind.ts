// The weapon a commander's crew brings home from a mission they won: Sol Court Recruits v2's roll and odds. It is of
// their own foundry, and the commander and the mission alone decide it, so no one's roll takes from another's.
import { perkPool } from './marketWeapon.ts';
import { roll } from './recruitIdentity.ts';
import { type Roster, storeGun } from './recruitRoster.ts';

/** Out of 100, from Easy to Grim: the roll below which a find is Common, Uncommon, Rare, Legendary, then Isotope. */
export const findOdds = [
  [45, 78, 95, 99, 100],
  [30, 67, 91, 98, 100],
  [19, 52, 83, 96, 100],
  [10, 36, 71, 93, 100],
  [4, 21, 55, 87, 100],
] as const;
/** The most guns an armory holds, as its crew's file has a limit: a find past it takes the place of the plainest spare
 *  one found before. */
export const GUNS_MOST = 300;
/** The frames a find may be: every one but the handguns. */
const FRAMES = 8;

/** Puts the weapon found on the mission `id`, flown at difficulty `level`, in the armory of `crew`: what it is. */
export function storeFind(crew: Roster, { id, place }: { id: string; place: string }, level: number) {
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
  const variant = Math.floor(chance('frame') * FRAMES);
  storeGun(crew, variant, `Recovered on ${place}.`, { found: { rarity, perks } });
  if (crew.guns.length > GUNS_MOST) {
    const worth = (gun: Roster['guns'][number]) => Number(gun['rarity']) * 100 + Number(gun['level']);
    const [plainest] = crew.guns
      .filter((gun) => gun['standard'] === false && crew.soldiers.every(({ weapon }) => weapon !== gun.id))
      .sort((one, other) => worth(one) - worth(other));
    crew.guns = crew.guns.filter((gun) => gun !== plainest);
  }
  return { variant, tier: rarity };
}
