// Who of a commander's crew can go down on a mission: everyone aboard with the gun they carry, the crew's own squad
// first, and why those cannot who cannot.
import type { ArmoryChoice } from '../armory.ts';
import { gearDesk } from './gearDesk.ts';
import { gunRecord } from './marketWeapon.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import type { Starfarer } from './starfarer.ts';
import { suppliesOf, type Supplies } from './supplies.ts';

export interface Mustered {
  readonly person: Starfarer;
  readonly gun: ArmoryChoice | null;
  /** Only the local armory knows this serial. It stays off the flight manifest. */
  readonly grade?: { readonly tier: number; readonly rarity: string };
  readonly unfit: 'Recovering' | 'No weapon' | null;
}
export interface Muster {
  readonly crew: readonly Mustered[];
  /** Who the crew's squad is, the one the player goes down as first. */
  readonly squad: readonly string[];
  readonly supplies: Supplies;
}

/** Those of a crew named by `ids`, in that order, who can go, each with the gun they carry: the first, whom the player
 *  goes down as, with the sight on the commander's `own` where it is the same gun. */
export function going({ crew }: Muster, ids: readonly (string | null)[], own?: ArmoryChoice) {
  return ids.flatMap((id, pad) => {
    const { person, gun, unfit } = crew.find((one) => one.person.id === id) ?? {};
    if (!person || !gun || unfit) return [];
    const same = !pad && own?.foundry === gun.foundry && own.variant === gun.variant;
    return [{ person, gun: same ? { ...gun, sight: own.sight } : gun }];
  });
}

/** The crew of `commander` at `now`; null for one who has none, or nobody in it. */
export function muster(open: () => RecruitStore, commander: string, now: number): Muster | null {
  const { crew } = recruitFile(open, commander),
    aboard = gearDesk(open, commander)?.crew;
  if (!crew?.faction || !aboard?.length) return null;
  const { faction, soldiers, guns, squad } = crew;
  return {
    squad: [...squad],
    supplies: suppliesOf(crew.market),
    crew: aboard.map((person) => {
      const { weapon: weaponId, recoveryUntil } = soldiers.find(({ id }) => id === person.id)!;
      // A soldier on loan carries the faction's own, which the vessel's armory leaves out.
      const held = guns.find((gun) => gun.id === weaponId && gun['lost'] === false);
      const weapon = held && gunRecord(held),
        perks = weapon?.perks.filter(({ active }) => active).map(({ name }) => name);
      return {
        person,
        ...(weapon && { grade: { tier: weapon.tier, rarity: weapon.rarity } }),
        gun: held
          ? { foundry: faction, variant: held['type'] as number, sight: 0, ...(perks?.length && { perks }) }
          : null,
        unfit: recoveryUntil > now ? 'Recovering' : held ? null : 'No weapon',
      };
    }),
  };
}
