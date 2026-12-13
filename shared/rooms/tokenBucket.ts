// How many messages one socket may send: an honest page sends one input a tick, 60 a second, in bunches when the
// network holds some up. Far more is a flood, which the room takes before its next tick, so everyone's snapshots
// would wait behind it.

/** Messages a second a socket earns: twice an honest page's. */
export const MESSAGES_A_SECOND = 120;
/** The most a socket holds unspent: two seconds of an honest page's inputs, so a bunch the network held up that long
 *  is still taken whole. However the messages fall, no second takes more than twice this. */
export const MESSAGES_BURST = 120;

/** A socket's allowance: it fills at `MESSAGES_A_SECOND` up to `MESSAGES_BURST`, and each message spends one. */
export class TokenBucket {
  private held = MESSAGES_BURST;
  private when: number;

  constructor(now: number) {
    this.when = now;
  }

  /** Spends one for a message at `now` (milliseconds): false when none is left, and the message is one too many. */
  take(now: number): boolean {
    this.held = Math.min(MESSAGES_BURST, this.held + ((now - this.when) / 1000) * MESSAGES_A_SECOND);
    this.when = now;
    if (this.held < 1) return false;
    this.held -= 1;
    return true;
  }
}
