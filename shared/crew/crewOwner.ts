// Whose crew it is: what a crew takes from its commander's saved file, as the rules write it.
import type { OpeningService, RecruitFaction } from './recruitRoster.ts';
import { type Sortie, sortieOf } from './sortie.ts';

/** What of a commander's saved file their crew reads. */
export interface CommanderFile {
  readonly alias: string;
  readonly pledge?: RecruitFaction | null;
  readonly practice?: boolean;
  readonly drill?: boolean;
  readonly soldierServicePoints?: number;
  readonly intro?: { readonly seed: number; readonly kills?: number };
  readonly haul?: { readonly bank: { readonly credits: number } };
  /** The last missions they flew, the newest last. */
  readonly sorties?: readonly unknown[];
}

export interface CrewOwner {
  readonly alias: string;
  readonly faction: RecruitFaction;
  /** The soldier the commander brought home, where their story had one. */
  readonly survivor?: OpeningService;
  /** All the Credits their missions ever paid. */
  readonly earned: number;
  readonly sorties?: readonly Sortie[];
}

export const serviceOf = ({ intro, soldierServicePoints = 0 }: CommanderFile): Pick<CrewOwner, 'survivor'> =>
  intro ? { survivor: { seed: intro.seed, points: soldierServicePoints, kills: intro.kills ?? 0 } } : {};

/** Null for a run with no commander's own crew: practice, a drill, or one who has not signed with a foundry. */
export function crewOwner(file: CommanderFile): CrewOwner | null {
  const { alias, pledge, practice, drill, haul, sorties = [] } = file;
  if (!alias || !pledge || practice || drill) return null;
  const flown = sorties.flatMap((each) => sortieOf(each) ?? []);
  return {
    ...{ alias, faction: pledge, ...serviceOf(file), earned: haul?.bank.credits ?? 0 },
    ...(flown.length && { sorties: flown }),
  };
}
