// Whose crew it is: what a crew takes from its commander's saved file, as the rules write it.
import type { OpeningService, RecruitFaction } from './recruitRoster.ts';
import type { Sortie } from './sortie.ts';

/** What of a commander's saved file their crew reads. */
export interface CommanderFile {
  readonly alias: string;
  readonly pledge?: RecruitFaction | null;
  readonly practice?: boolean;
  readonly drill?: boolean;
  readonly soldierServicePoints?: number;
  readonly intro?: { readonly seed: number; readonly kills?: number };
  readonly haul?: { readonly bank: { readonly credits: number } };
}

/** What missions have brought a commander that their file does not hold: all the Shards they ever found, and the last
 *  few they flew, the newest last. */
export interface MissionEarnings {
  readonly shards: number;
  readonly sorties: readonly Sortie[];
}

export interface CrewOwner extends Partial<MissionEarnings> {
  readonly alias: string;
  readonly faction: RecruitFaction;
  /** The soldier the commander brought home, where their story had one. */
  readonly survivor?: OpeningService;
  /** All the Credits their missions ever paid. */
  readonly earned: number;
}

export const serviceOf = ({ intro, soldierServicePoints = 0 }: CommanderFile): Pick<CrewOwner, 'survivor'> =>
  intro ? { survivor: { seed: intro.seed, points: soldierServicePoints, kills: intro.kills ?? 0 } } : {};

/** Null for a run with no commander's own crew: practice, a drill, or one who has not signed with a foundry. */
export function crewOwner(file: CommanderFile, earnings?: MissionEarnings): CrewOwner | null {
  const { alias, pledge, practice, drill, haul } = file;
  if (!alias || !pledge || practice || drill) return null;
  return {
    ...{ alias, faction: pledge, ...serviceOf(file), earned: haul?.bank.credits ?? 0 },
    ...(earnings && { shards: earnings.shards, sorties: earnings.sorties }),
  };
}
