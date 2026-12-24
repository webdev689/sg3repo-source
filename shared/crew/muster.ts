// Who of a commander's crew can go down on a mission: everyone aboard with the gun they carry, the crew's own squad
// first, and why those cannot who cannot.
import type { Soldier } from '../rooms/rally.ts';
import type { ArmoryChoice } from '../armory.ts';
import { gearDesk } from './gearDesk.ts';
import { gunRecord } from './marketWeapon.ts';
import type { Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import { fieldRecord, type Starfarer } from './starfarer.ts';

export interface Mustered {
  readonly person: Starfarer;
  readonly gun: ArmoryChoice | null;
  readonly unfit: 'Recovering' | 'No weapon' | null;
}
export interface Muster {
  readonly crew: readonly Mustered[];
  /** Who the crew's squad is, the one the player goes down as first. */
  readonly squad: readonly string[];
}

/** The perks a gun's level has woken. */
function perksOf(gun: Roster['guns'][number]) {
  const woken = gunRecord(gun)?.perks.filter(({ active }) => active) ?? [];
  return woken.length ? { perks: woken.map(({ name }) => name) } : {};
}

/** The crew of `commander` at `now`; null for one who has none, or nobody in it. */
export function muster(open: () => RecruitStore, commander: string, now: number): Muster | null {
  const { crew } = recruitFile(open, commander),
    aboard = gearDesk(open, commander)?.crew;
  if (!crew?.faction || !aboard?.length) return null;
  const { faction, soldiers, guns, squad } = crew;
  return {
    squad: [...squad],
    crew: aboard.map((person) => {
      const { weapon, recoveryUntil } = soldiers.find(({ id }) => id === person.id)!;
      // A soldier on loan carries the faction's own, which the vessel's armory leaves out.
      const held = guns.find((gun) => gun.id === weapon && gun['lost'] === false);
      return {
        person,
        gun: held ? { foundry: faction, variant: held['type'] as number, sight: 0, ...perksOf(held) } : null,
        unfit: recoveryUntil > now ? 'Recovering' : held ? null : 'No weapon',
      };
    }),
  };
}

/** One of them who can go, as their mission's room is told by the accounts: by their name in their crew's file. */
export interface Fit extends Soldier {
  readonly id: string;
}
export const fitOf = (all: Muster | null): Fit[] | null =>
  all &&
  all.crew.flatMap(({ person, gun, unfit }) => {
    const { id, name, call, seed, points } = person;
    return gun && !unfit
      ? [{ id, name, call, faction: gun.foundry, seed, points, gun, field: fieldRecord(person) }]
      : [];
  });
