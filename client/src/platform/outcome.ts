/** A mission over: how, how long it took, and what it was to do: the health in hundredths of the machine a held place
 *  was held for, or the jobs done of an open mission's. */
export type Outcome = {
  readonly kind: 'outcome';
  readonly how: 'out' | 'left' | 'lost' | 'down';
  readonly seconds: number;
  /** Its room ran it, and has told the crew what it did to them; the next begins at the vessel's pads. */
  readonly shared?: boolean;
} & ({ readonly machine: number } | { readonly jobs: readonly [done: number, all: number] });
