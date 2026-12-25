/** What a mission did at its region's front, where it is still open: the shares of it the player's side had and has. */
export interface FrontNews {
  readonly site: string;
  readonly share: readonly [was: number, now: number] | null;
}
/** A mission over: how, how long it took, and what it was to do: the health in hundredths of the machine a held place
 *  was held for, the jobs done of an open mission's, or, of a fight, the posts its squad's side has and what each army
 *  has left. */
export type Outcome = {
  readonly kind: 'outcome';
  readonly how: 'out' | 'left' | 'lost' | 'down';
  readonly seconds: number;
  /** One a room ran, whose next is chosen at the pads again. */
  readonly shared?: boolean;
  /** What it paid the player, where it was one that pays. */
  readonly paid?: { readonly credits: number; readonly alloy: number; readonly shards: number };
} & (
  | { readonly machine: number }
  | { readonly jobs: readonly [done: number, all: number] }
  | { readonly posts: readonly [held: number, all: number]; readonly left: readonly [ours: number, theirs: number] }
);
