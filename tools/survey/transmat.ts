// The trip down from the vessel's pads, by the game's own clock: the scan covers what was on screen, waits until the
// soldier is on the ground, then clears.
import { TRANSFER } from '../../client/src/gpu/passage.ts';

export class Transmat {
  /** Seconds into the scan, or -1 where there is none. */
  age = -1;
  private last = 0;
  private change: (() => void) | undefined;

  /** Nothing behind the scan can be seen. */
  get covered() {
    return this.age >= 0 && this.age <= TRANSFER.cover;
  }
  /** Starts a trip, unless one is on. `change` is called behind full cover. */
  go(change: () => void) {
    if (this.age >= 0) return;
    this.age = 0;
    this.change = change;
  }
  stop() {
    this.age = -1;
    this.change = undefined;
  }
  /** Moves the scan on to `now`, in milliseconds. Whether it looks any different. */
  frame(now: number, arrived: boolean): boolean {
    const dt = Math.max(0, Math.min(1 / 15, (now - this.last) / 1000)),
      was = this.age;
    this.last = now;
    if (was < 0) return false;
    this.age = Math.min(was + dt, arrived && !this.change ? TRANSFER.end : TRANSFER.cover);
    if (this.age === TRANSFER.cover && this.change) {
      const { change } = this;
      this.change = undefined;
      change();
    }
    if (this.age === TRANSFER.end) this.age = -1;
    return this.age !== was;
  }
}
