// The trip down from the vessel's pads, by the game's own clock: the scan covers what was on screen, waits until the
// soldier is on the ground, then clears.
import { TRANSFER } from '../../client/src/gpu/passage.ts';

export class Transmat {
  /** Seconds into the scan, or -1 where there is none. */
  age = -1;
  /** How far in the scan on the screen is, as the drawing thread says. A slow one runs behind the clock. */
  drawn = -1;
  private asked = -1;
  private last = 0;
  private change: (() => void) | undefined;

  /** Nothing behind the scan can be seen. */
  get covered() {
    return this.age >= 0 && this.age <= TRANSFER.cover;
  }
  /** Starts a trip, unless one is on. `change` is called once full cover has been drawn. */
  go(change: () => void) {
    if (this.age >= 0) return;
    this.age = 0;
    this.drawn = this.asked = -1;
    this.change = change;
  }
  stop() {
    this.age = -1;
    this.change = undefined;
  }
  /** Moves the scan on to `now`, in milliseconds. Whether to draw it: never while the last is still on its way. */
  frame(now: number, arrived: boolean): boolean {
    const dt = Math.max(0, Math.min(1 / 15, (now - this.last) / 1000));
    this.last = now;
    if (this.age < 0) return false;
    this.age = Math.min(this.age + dt, arrived && !this.change ? TRANSFER.end : TRANSFER.cover);
    if (this.drawn >= TRANSFER.cover && this.change) {
      const { change } = this;
      this.change = undefined;
      change();
    }
    if (this.drawn >= TRANSFER.end) this.age = -1;
    if (this.age < 0 || this.asked !== this.drawn || this.age === this.asked) return false;
    this.asked = this.age;
    return true;
  }
}
