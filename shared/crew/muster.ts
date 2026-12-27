// Who of a commander's crew can go down on a mission: everyone aboard with the gun they carry, the crew's own squad
// first, and why those cannot who cannot.
import { fittedGun } from './weaponKit.ts';
import type { ArmoryChoice } from '../armory.ts';
import type { CargoGrid } from '../cargo.ts';
import { squadFirst } from './gearDesk.ts';
import { type Down, downOf } from './losses.ts';
import { gunRecord } from './marketWeapon.ts';
import type { Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import type { Starfarer } from './starfarer.ts';
import { isStock, storageLimit, storageOf } from './storage.ts';
import { suppliesOf, type Supplies } from './supplies.ts';

export interface Mustered {
  readonly person: Starfarer;
  readonly gun: ArmoryChoice | null;
  /** That gun's own id aboard, which is told to nobody but whoever settles the mission. */
  readonly held: string | null;
  /** The briefing can show the weapon’s grade without exposing its serial. */
  readonly grade?: { readonly tier: number; readonly rarity: string };
  /** When they are back on duty, null for whoever is. */
  readonly back: number | null;
  readonly pack?: CargoGrid;
  /** What goes down with them, for whoever settles the mission: the pack and the gun in hand, where it is no loan's. */
  readonly down?: readonly Down[];
  readonly unfit: 'Clear storage' | 'Recovering' | 'No weapon' | null;
}
export interface Muster {
  readonly crew: readonly Mustered[];
  /** Who the crew's squad is, the one the player goes down as first. */
  readonly squad: readonly string[];
  readonly supplies: Supplies;
}

/** Those of a crew named by `ids`, in that order, who can go, each with the gun they carry. The sight of the
 *  commander's `own` goes on a gun with no `tuning` alone, and every gun aboard has one. */
export function going({ crew }: Muster, ids: readonly (string | null)[], own?: ArmoryChoice) {
  return ids.flatMap((id, pad) => {
    // A stale selection must never place the same soldier, pack and equipped gun on two pads.
    if (ids.indexOf(id) !== pad) return [];
    const { person, gun, held = null, unfit, pack } = crew.find((one) => one.person.id === id) ?? {};
    if (!person || !gun || unfit) return [];
    const same = !pad && !gun.tuning && own?.foundry === gun.foundry && own.variant === gun.variant;
    return [{ person, held, ...(pack && { pack }), gun: same ? { ...gun, sight: own.sight } : gun }];
  });
}

const fitness = (back: number | null, gun: ArmoryChoice | null) =>
  back === null ? (gun ? null : 'No weapon') : 'Recovering';

/** `was` as it is at `now`, with whoever is back on duty since: the very same where nobody is. */
export function mustersAt(was: Muster, now: number): Muster {
  const rested = ({ back }: Mustered) => back !== null && back <= now;
  if (!was.crew.some(rested)) return was;
  return {
    ...was,
    crew: was.crew.map((one) =>
      rested(one)
        ? { ...one, back: null, unfit: one.unfit === 'Clear storage' ? one.unfit : fitness(null, one.gun) }
        : one,
    ),
  };
}

/** The crew of `commander` at `now`; null for one who has none, or nobody in it. */
export function muster(open: () => RecruitStore, commander: string, now: number): Muster | null {
  const { crew } = recruitFile(open, commander);
  return crew && mustered(crew, now);
}

/** Those of `crew` as they are at `now`; null for one with nobody in it. */
export function mustered(crew: Roster, now: number): Muster | null {
  const aboard = squadFirst(crew);
  if (!crew.faction || !aboard.length) return null;
  const { faction, soldiers, guns, squad } = crew;
  const grids = storageOf(crew);
  // The workshop's goods lie in one stack of each, however many come aboard.
  const full =
    Object.values(grids).flatMap(({ items }) => items.filter((item) => !isStock(item))).length > storageLimit;
  return {
    squad: [...squad],
    supplies: suppliesOf(crew.market),
    crew: aboard.map((person) => {
      const { weapon: weaponId, recoveryUntil } = soldiers.find(({ id }) => id === person.id)!;
      // A soldier on loan carries the faction's own, which the vessel's armory leaves out.
      const held = guns.find((gun) => gun.id === weaponId && gun['lost'] === false);
      const weapon = held && gunRecord(held),
        perks = weapon?.perks.filter(({ active }) => active).map(({ name }) => name);
      const gun = held
        ? {
            foundry: faction,
            variant: held['type'] as number,
            // Even an unreadable old roll is an issued serial, so it gets no practice sight.
            ...(weapon ? fittedGun(weapon) : { sight: 0, tuning: {} }),
            ...(perks?.length && { perks }),
          }
        : null;
      const back = recoveryUntil > now ? recoveryUntil : null;
      const pack = grids[person.id]!;
      return {
        ...{ person, gun, held: held?.id ?? null, back, unfit: full ? 'Clear storage' : fitness(back, gun) },
        ...{ pack, down: downOf([...pack.items, ...(grids['equipped-' + person.id]?.items ?? [])]) },
        ...(weapon && { grade: { tier: weapon.tier, rarity: weapon.rarity } }),
      };
    }),
  };
}
