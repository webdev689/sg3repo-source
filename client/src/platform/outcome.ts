// A mission over, as the results screen shows it.
import type { recoveredStock } from '../../../shared/fieldCargo.ts';
import type { Extraction } from '../../../shared/crew/sortie.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { FieldAction, FieldOrder } from '../../../shared/war/cause.ts';
import type { PostHolder } from './postMark.ts';

/** What a mission did at its region's front, where it is still open: the shares of it the player's side had and has. */
export interface FrontNews {
  readonly site: string;
  readonly share: readonly [was: number, now: number] | null;
}

// An open front can be within a fraction of a point of either end. Rounding must not announce a victory.
export function frontPercent(share: number, fixed = false): string {
  const shown = (share * 100).toFixed(1);
  if (share > 0 && shown === '0.0') return 'under 0.1%';
  if (share < 1 && shown === '100.0') return 'over 99.9%';
  return `${fixed ? shown : Number(shown)}%`;
}

/** One who went, and how they came home, as the crew's debrief has it. */
export interface Returned {
  readonly record: Starfarer | null;
  readonly name: string;
  readonly call: string;
  readonly kills: number;
  readonly status: Extraction;
  readonly you: boolean;
  /** The commander whose soldier they are, where it is another one's. */
  readonly of: string;
  /** Public ID of the commander credited at launch, even during a relief loan. */
  readonly pilot?: string;
}
export const homecomings: Readonly<Record<Extraction, string>> = {
  standing: 'Walked out',
  carried: 'Carried out',
  left: 'Left behind',
};

/** Something an open mission asked: how many of a camp's nests are left, or whether its machine was started. */
export type Asked = { readonly done: boolean } & (
  | { readonly task: 'order'; readonly title: string }
  | { readonly task: 'machine'; readonly started: boolean }
  | { readonly task: 'carry' }
  | { readonly task: 'nest'; readonly left: number; readonly nests: number }
);

/** How it ended, how long it took, who went, and what it was to do: the health in hundredths of the machine a held
 *  place was held for, an open mission's jobs, or, of a fight, who has each post and what each army has left. */
export type Outcome = {
  readonly kind: 'outcome';
  readonly how: 'out' | 'left' | 'lost' | 'down';
  /** The work can be done before the squad falls on the way to the transmat. */
  readonly primary: boolean;
  readonly world: string;
  /** Where on it, for a mission at one of the galaxy map's places. */
  readonly site: string;
  readonly level: number;
  readonly seconds: number;
  readonly team: readonly Returned[];
  /** The revives a squad had left, and all it was given. */
  readonly revives: readonly [left: number, given: number] | null;
  /** One a room ran, whose next is chosen at the galaxy map again. */
  readonly shared?: boolean;
  readonly borrowed?: boolean;
  /** Optional work alongside the garrison, separate from the mission and its pay. */
  readonly field?: Pick<FieldOrder, 'ours'> & { readonly sites: readonly FieldAction[] };
  /** Only this commander's field finds and the stacks their carriers left behind. */
  readonly recovery?: ReturnType<typeof recoveredStock> & { readonly lost: number };
  /** What it paid the player, where it was one that pays. */
  readonly paid?: Readonly<Record<'credits' | 'alloy' | 'shards' | 'weapon', number>>;
} & (
  | {
      readonly expedition: {
        readonly powered: boolean;
        readonly opened: boolean;
        readonly shortcut: boolean;
        readonly job?: number;
        readonly contract?: {
          readonly kind: number;
          readonly action?: number;
          readonly survivor: boolean;
          readonly power: number;
          readonly depth: number;
        };
        readonly copied?: boolean;
        readonly circuit?: boolean;
      };
    }
  | { readonly machine: number }
  | { readonly jobs: readonly Asked[]; readonly order?: number }
  | { readonly posts: readonly PostHolder[]; readonly armies: readonly [ours: Army, theirs: Army] }
);
interface Army {
  readonly left: number;
  readonly full: number;
}
