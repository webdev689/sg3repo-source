// A press held for a time before it acts, for what cannot be taken back: a deletion, a purchase.

/** How long a deletion is held, milliseconds. */
export const DELETE_MS = 2000;

/** One such control, held by any of its ways: its share of the full time as it goes, and whether it acts now, once a
 *  hold. */
export class Hold {
  private since: number | null = null;
  private spent = false;
  private readonly time: number;

  constructor(time = DELETE_MS) {
    this.time = time;
  }

  /** Whether it is `held` at `now`, milliseconds. */
  hold(held: boolean, now: number): { readonly share: number; readonly done: boolean } {
    if (!held) [this.since, this.spent] = [null, false];
    if (!held || this.spent) return { share: 0, done: false };
    this.since ??= now;
    const share = Math.min(1, (now - this.since) / this.time);
    this.spent = share === 1;
    return { share: this.spent ? 0 : share, done: this.spent };
  }
}

/** Has a finger that slides off the control it pressed leave it, as a mouse does. The browser otherwise keeps a touch
 *  on what it landed on, and the hold goes on to its end. */
export function letSlide({ target, pointerId }: PointerEvent): void {
  const pressed = target as Element;
  if (pressed.hasPointerCapture(pointerId)) pressed.releasePointerCapture(pointerId);
}
