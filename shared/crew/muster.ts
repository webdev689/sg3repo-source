// Who of a commander's crew can go down on a mission: everyone aboard with the gun they carry, the crew's own squad
// first, and why those cannot who cannot.
import type { ArmoryChoice } from '../armory.ts';
import { squadFirst } from './gearDesk.ts';
import { gunRecord } from './marketWeapon.ts';
import type { Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import type { Starfarer } from './starfarer.ts';
import { suppliesOf, type Supplies } from './supplies.ts';

export interface Mustered {
  readonly person: Starfarer;
  readonly gun: ArmoryChoice | null;
  /** That gun's own id aboard, which is told to nobody but whoever settles the mission. */
  readonly held: string | null;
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
    const { person, gun, held = null, unfit } = crew.find((one) => one.person.id === id) ?? {};
    if (!person || !gun || unfit) return [];
    const same = !pad && own?.foundry === gun.foundry && own.variant === gun.variant;
    return [{ person, gun: same ? { ...gun, sight: own.sight } : gun, held }];
  });
}

/** The perks a gun's level has woken. */
function perksOf(gun: Roster['guns'][number]) {
  const woken = gunRecord(gun)?.perks.filter(({ active }) => active) ?? [];
  return woken.length ? { perks: woken.map(({ name }) => name) } : {};
}

/** The crew of `commander` at `now`; null for one who has none, or nobody in it. */
export function muster(open: () => RecruitStore, commander: string, now: number): Muster | null {
  const { crew } = recruitFile(open, commander),
    aboard = crew ? squadFirst(crew) : [];
  if (!crew?.faction || !aboard.length) return null;
  const { faction, soldiers, guns, squad } = crew;
  return {
    squad: [...squad],
    supplies: suppliesOf(crew.market),
    crew: aboard.map((person) => {
      const { weapon, recoveryUntil } = soldiers.find(({ id }) => id === person.id)!;
      // A soldier on loan carries the faction's own, which the vessel's armory leaves out.
      const held = guns.find((gun) => gun.id === weapon && gun['lost'] === false);
      return {
        person,
        gun: held ? { foundry: faction, variant: held['type'] as number, sight: 0, ...perksOf(held) } : null,
        held: held?.id ?? null,
        unfit: recoveryUntil > now ? 'Recovering' : held ? null : 'No weapon',
      };
    }),
  };
}
