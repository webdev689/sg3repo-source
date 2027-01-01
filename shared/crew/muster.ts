import { issue } from '../union/uniform.ts';
import { guns as gunsInStock } from '../union/catalog.ts';
// Who of a commander's crew can go down on a mission: everyone aboard with the gun they carry, the crew's own squad
// first, and why those cannot who cannot.
import { fittedGun } from './weaponKit.ts';
import type { ArmoryChoice } from '../armory.ts';
import type { CargoGrid } from '../cargo.ts';
import { crossTrained, squadFirst } from './gearDesk.ts';
import { type Down, downOf } from './losses.ts';
import { isProtection, wornSlots, protectionTotal } from './protection.ts';
import { gunRecord } from './marketWeapon.ts';
import { reservedGear, type Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import type { Starfarer } from './starfarer.ts';
import { equippedKey, storageLimit, storageOf } from './storage.ts';
import { suppliesOf, type Supplies } from './supplies.ts';

export interface Mustered {
  readonly person: Starfarer;
  readonly gun: ArmoryChoice | null;
  /** That gun's own id aboard, which is told to nobody but whoever settles the mission. */
  readonly held: string | null;
  readonly secondary?: ArmoryChoice;
  readonly secondaryHeld?: string;
  /** The briefing can show the weapon’s grade without exposing its serial. */
  readonly grade?: { readonly tier: number; readonly rarity: string; readonly nickname?: string };
  /** When they are back on duty, null for whoever is. */
  readonly back: number | null;
  readonly pack?: CargoGrid;
  /** The settlement record includes the pack, worn gear and both issued weapons, excluding loans. */
  readonly down?: readonly Down[];
  readonly unfit: 'Clear storage' | 'Recovering' | 'No weapon' | null;
}
export interface Muster {
  readonly crew: readonly Mustered[];
  /** Who the crew's squad is, the one the player goes down as first. */
  readonly squad: readonly string[];
  readonly supplies: Supplies;
}

/** Those of a crew named by `ids`, in that order, who can go, each with the gun they carry. */
export function going({ crew }: Muster, ids: readonly (string | null)[]) {
  return ids.flatMap((id, pad) => {
    // A stale selection must never place the same soldier, pack and equipped gun on two pads.
    if (ids.indexOf(id) !== pad) return [];
    const {
      person,
      gun,
      held = null,
      secondary,
      secondaryHeld,
      unfit,
      pack,
    } = crew.find((one) => one.person.id === id) ?? {};
    if (!person || !gun || unfit) return [];
    return [
      { person, held, ...(pack && { pack }), gun, ...(secondary && secondaryHeld && { secondary, secondaryHeld }) },
    ];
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
  const reforged = issue(crew.unionKit, faction);
  // Resolve each equipped serial with its own active perks and fittings. Both slots share the legacy fallback.
  const fitted = (serial: string) => {
    const copy = guns.find((gun) => gun.id === serial && gun['lost'] === false);
    if (!copy) return;
    const weapon = gunRecord(copy);
    const perks = weapon?.perks.filter(({ active }) => active).map(({ name }) => name);
    const gun: ArmoryChoice = {
      foundry: faction,
      variant: copy['type'] as number,
      // Even an unreadable old roll is an issued serial, so it gets no practice sight.
      ...(weapon ? fittedGun(weapon) : { sight: 0, tuning: {} }),
      ...(perks?.length && { perks }),
    };
    return { gun, held: copy.id, weapon };
  };
  const full = reservedGear(crew) > storageLimit;
  return {
    squad: [...squad],
    supplies: suppliesOf(crew.market),
    crew: aboard.map((person) => {
      const member = soldiers.find(({ id }) => id === person.id)!;
      // A soldier on loan carries the faction's own, which the vessel's armory leaves out.
      // The Reforge travels on the equipped primary's serial. The locker copy
      // keeps its own rolls, history, cargo footprint and risk on extraction.
      const { gun: base = null, held = null, weapon } = fitted(member.weapon) ?? {};
      const gun = base && reforged ? reforged : base;
      const axis = reforged && crew.unionKit?.equipped.find((key) => gunsInStock.includes(key));
      const other = gun && member.secondary && crossTrained(person) && fitted(member.secondary);
      const back = member.recoveryUntil > now ? member.recoveryUntil : null;
      const pack = grids[person.id]!;
      const worn = wornSlots.flatMap((slot) => grids[slot + '-' + person.id]?.items ?? []);
      const pieces = worn.flatMap((item) => (isProtection(item.kind) ? [{ ...item, kind: item.kind }] : []));
      const down = downOf([
        ...pack.items,
        ...(grids[equippedKey(person.id)]?.items ?? []),
        ...(grids[equippedKey(person.id, 'secondary')]?.items ?? []),
      ]);
      for (const piece of downOf(worn)) down.push({ ...piece, worn: true });
      return {
        person: {
          ...person,
          ...(other && { secondary: other.gun }),
          ...(pieces.length && { protection: protectionTotal(pieces) }),
        },
        gun,
        held,
        pack,
        down,
        back,
        unfit: full ? 'Clear storage' : fitness(back, gun),
        ...(other && { secondary: other.gun, secondaryHeld: other.held }),
        ...(weapon && {
          grade: {
            tier: weapon.tier,
            rarity: weapon.rarity,
            ...(axis
              ? { nickname: 'Deep Reach · ' + axis[0]!.toUpperCase() + axis.slice(1) }
              : weapon.nickname
                ? { nickname: weapon.nickname }
                : {}),
          },
        }),
      };
    }),
  };
}
