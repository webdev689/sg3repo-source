// Time as a room's host reads it, behind a small interface, so tests step it by hand.

/** The host's clock and timers. Each timer gives back what stops it. */
export interface Clock {
  /** Milliseconds, only ever moving forward. */
  now(): number;
  every(millis: number, fire: () => void): () => void;
  after(millis: number, fire: () => void): () => void;
}

/** The platform's own time, the same in the Workers, a browser's worker and Node. */
export const realClock: Clock = {
  now: () => performance.now(),
  every: (millis, fire) => {
    const timer = setInterval(fire, millis);
    return () => clearInterval(timer);
  },
  after: (millis, fire) => {
    const timer = setTimeout(fire, millis);
    return () => clearTimeout(timer);
  },
};
