// Who of a commander's crew can go down on a mission: everyone aboard with the gun they carry, the crew's own squad
// first, and why those cannot who cannot.
import type { ArmoryChoice } from '../armory.ts';
import { gearDesk } from './gearDesk.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import type { Starfarer } from './starfarer.ts';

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
        gun: held ? { foundry: faction, variant: held['type'] as number, sight: 0 } : null,
        unfit: (recoveryUntil as number) > now ? 'Recovering' : held ? null : 'No weapon',
      };
    }),
  };
}
