/** A mission to hold a place, over: how, the machine's health in hundredths, and how long it took. */
export interface Outcome {
  readonly kind: 'outcome';
  readonly how: 'out' | 'left' | 'lost' | 'down';
  readonly machine: number;
  readonly seconds: number;
}
