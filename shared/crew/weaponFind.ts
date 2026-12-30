// The weapon a commander's crew brings home from a mission they won: Sol Court Recruits v2's roll and odds. It is of
// their own foundry, and the commander and the mission alone decide it, so no one's roll takes from another's.
import { archetypesFor, variantFor } from '../armory.ts';
import { vessel } from './cargo.ts';
import { gunRecord, perkPool } from './marketWeapon.ts';
import type { Sortie } from './sortie.ts';
import { weaponMark } from './weaponNames.ts';
import { roll } from './recruitIdentity.ts';
import { armory, armorySize, GUNS_MOST, type Roster, standardRoll, storeGun } from './recruitRoster.ts';
import { breakGun } from './storage.ts';

/** Out of 100, from Easy to Grim: the roll below which a find is Common, Uncommon, Rare, Legendary, then Isotope. */
export const findOdds = [
  [45, 78, 95, 99, 100],
  [30, 67, 91, 98, 100],
  [19, 52, 83, 96, 100],
  [10, 36, 71, 93, 100],
  [4, 21, 55, 87, 100],
] as const;
export { GUNS_MOST };
/** The frames a find may be: both legacy variants in all five families. */
export const FRAMES = 10;

/** Rolls the weapon once, before deployment, none of the variants `used` already. The inspect panel and the debrief use
 *  the same record. */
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
  const frames = Array.from({ length: FRAMES }, (_none, index) => index).filter((index) => !used.includes(index));
  const frame = frames[Math.floor(chance('frame') * frames.length)]!;
  // A cadence can turn a frame into the other variant of its family, which may be used. Its own never is.
  const cadences = archetypesFor(frame).filter((cadence) => !used.includes(variantFor(frame, cadence)));
  const archetype = cadences[Math.floor(chance('cadence') * cadences.length)]!;
  const variant = variantFor(frame, archetype);
  const nameMark = weaponMark(faction, variant, 'field', id);
  const weapon = gunRecord({
    nameMark,
    ...{ ...standardRoll(), id, f: faction, type: variant, archetype, rarity, perks },
    ...{ lost: false, history: [], standard: false, owner: commander },
  });
  if (!weapon) throw Error('Weapon roll did not resolve.');
  return { variant, tier: rarity, archetype, weapon, perks, nameMark };
}

/** Puts the weapon found on the mission `id`, flown at difficulty `level`, in the armory of `crew`: what it is. For a
 *  debrief that was already waiting before there were packs to bring one home in. */
export function storeFind(
  crew: Roster,
  { id, place }: { id: string; place: string },
  level: number,
  pending: readonly Sortie[] = [],
) {
  const { variant, tier, archetype, perks, nameMark } = rollFind(crew, id, level);
  const own = storeGun(crew, variant, `Recovered on ${place}.`, { found: { rarity: tier, perks }, nameMark });
  crew.guns.at(-1)!['archetype'] = archetype;
  const recycled = makeRoom(crew, pending);
  return {
    ...{ variant, tier, archetype },
    ...(recycled.length && {
      recycled: recycled.map((gun) => Number(gun['rarity'])),
      converted: recycled.some((gun) => gun.id === own),
    }),
  };
}

/** Lets the plainest spares go while there are too many, free issue before a find that is no better. One that somebody
 *  carries, took down in a pack, locks, borrows or bought is no spare. Today's finds still ride in their
 *  carriers' packs, but must compete for the remaining slots just like a find placed in storage. */
export function makeRoom(crew: Roster, pending: readonly Sortie[], finds: ReadonlySet<string> = new Set()) {
  const over = armorySize(crew) - GUNS_MOST;
  if (over <= 0) return [];
  const kept = new Set([
    ...crew.soldiers.flatMap(({ weapon, secondary }) => [weapon, secondary]),
    ...pending.flatMap(({ team, cargo = [] }) => [
      ...team.flatMap(({ gun, secondary }) => [gun, secondary]),
      ...cargo.flatMap(({ deployed, equipped, secondary }) => [...deployed, equipped, secondary]),
    ]),
    ...(crew.market?.weapons.map(({ gun }) => gun) ?? []),
  ]);
  const worth = (gun: Roster['guns'][number]) =>
    Number(gun['rarity']) * 100 + Number(gun['level']) + (gun['standard'] === false ? 0.5 : 0);
  const spares = armory(crew)
    .filter(
      (gun) =>
        !kept.has(gun.id) &&
        !gun['purchased'] &&
        !gun.locked &&
        ((gun.stowed?.where ?? vessel) === vessel || finds.has(gun.id)) &&
        gun['level'] === 1 &&
        !gun['xp'] &&
        !Object.values(gun['upgrades'] ?? {}).some(Boolean) &&
        !gun['skin'] &&
        !gun['plus'] &&
        !Object.keys(gun['attachments'] ?? {}).length &&
        gunRecord(gun),
    )
    .sort((one, other) => worth(one) - worth(other));
  const gone = spares.slice(0, over);
  for (const { id } of gone) breakGun(crew, id);
  return gone;
}
