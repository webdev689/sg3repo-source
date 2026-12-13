// A clock the tests step by hand. A timer fires once however late it is, as a stalled event loop fires a late
// interval once.

import type { Clock } from './clock.ts';

interface Timer {
  at: number;
  readonly every: number | null;
  readonly fire: () => void;
  stopped: boolean;
}

export class HandClock implements Clock {
  private time = 0;
  private timers: Timer[] = [];

  now(): number {
    return this.time;
  }

  every(millis: number, fire: () => void): () => void {
    return this.add({ at: this.time + millis, every: millis, fire, stopped: false });
  }

  after(millis: number, fire: () => void): () => void {
    return this.add({ at: this.time + millis, every: null, fire, stopped: false });
  }

  /** How many timers wait to fire. */
  get waiting(): number {
    return this.timers.filter((timer) => !timer.stopped).length;
  }

  /** Moves time on by `millis`, firing each timer that came due, earliest first, once. */
  advance(millis: number): void {
    this.time += millis;
    for (const timer of [...this.timers].sort((one, other) => one.at - other.at)) {
      if (timer.stopped || timer.at > this.time) continue;
      timer.fire();
      if (timer.every === null) timer.stopped = true;
      else while (timer.at <= this.time) timer.at += timer.every;
    }
    this.timers = this.timers.filter((timer) => !timer.stopped);
  }

  private add(timer: Timer): () => void {
    this.timers.push(timer);
    return () => {
      timer.stopped = true;
    };
  }
}
