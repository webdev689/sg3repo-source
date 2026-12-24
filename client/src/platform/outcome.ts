/** A mission over: how, how long it took, and what it was to do: the health in hundredths of the machine a held place
 *  was held for, the jobs done of an open mission's, or, of a fight, the posts its squad's side has and what each army
 *  has left. */
export type Outcome = {
  readonly kind: 'outcome';
  readonly how: 'out' | 'left' | 'lost' | 'down';
  readonly seconds: number;
  /** The Company's, which goes on another together, from its vessel. */
  readonly shared?: boolean;
} & (
  | { readonly machine: number }
  | { readonly jobs: readonly [done: number, all: number] }
  | { readonly posts: readonly [held: number, all: number]; readonly left: readonly [ours: number, theirs: number] }
);
