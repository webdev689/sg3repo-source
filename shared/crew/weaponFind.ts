// The weapon a commander's crew brings home from a mission they won: Sol Court Recruits v2's roll and odds. It is of
// their own foundry, and the commander and the mission alone decide it, so no one's roll takes from another's.
import { archetypesFor, variantFor } from '../armory.ts';
import { addCargo, yieldFor } from './cargo.ts';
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
/** The most guns an armory holds, as its crew's file has a limit: a find past it takes the place of the plainest spare,
 *  one issued free or found before. */
export const GUNS_MOST = 300;
/** The frames a find may be: both legacy variants in all five families. */
const FRAMES = 10;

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
  const frame = Math.floor(chance('frame') * FRAMES);
  const archetype = archetypesFor(frame)[Math.floor(chance('cadence') * 3)]!;
  const variant = variantFor(frame, archetype);
  const idOfFind = storeGun(crew, variant, `Recovered on ${place}.`, { found: { rarity, perks } });
  crew.guns.at(-1)!['archetype'] = archetype;
  const recycled = makeRoom(crew);
  if (!recycled.length) return { variant, tier: rarity, archetype };
  return {
    variant,
    tier: rarity,
    archetype,
    recycled: recycled.map((gun) => Number(gun['rarity'])),
    converted: recycled.some((gun) => gun.id === idOfFind),
  };
}

/** Lets the plainest spares go while there are too many, free issue before a find that is no better. One that somebody
 *  carries, that is on loan, or that was bought, as its receipt says, is no spare. */
function makeRoom(crew: Roster) {
  const over = crew.guns.length - GUNS_MOST;
  if (over <= 0) return [];
  const kept = new Set([
    ...crew.soldiers.map(({ weapon }) => weapon),
    ...(crew.market?.weapons.map(({ gun }) => gun) ?? []),
  ]);
  const worth = (gun: Roster['guns'][number]) =>
    Number(gun['rarity']) * 100 + Number(gun['level']) + (gun['standard'] === false ? 0.5 : 0);
  const spares = crew.guns
    .filter(
      (gun) =>
        !kept.has(gun.id) &&
        !gun['loan'] &&
        !gun['purchased'] &&
        gun['level'] === 1 &&
        !gun['xp'] &&
        !Object.values(gun['upgrades'] ?? {}).some(Boolean) &&
        !gun['skin'] &&
        !gun['plus'] &&
        !Object.keys(gun['attachments'] ?? {}).length,
    )
    .sort((one, other) => worth(one) - worth(other));
  const gone = new Set(spares.slice(0, over));
  crew.guns = crew.guns.filter((gun) => !gone.has(gun));
  for (const gun of gone) {
    for (const [item, count] of yieldFor(Number(gun['rarity']))) addCargo(crew, item, 0, count);
  }
  return [...gone];
}
