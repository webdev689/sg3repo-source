// The player's own probe, predicted: each tick's input is stepped at once by the same rules the room runs, numbered,
// sent, and kept until the room takes it. The room's word is the truth at the input it last took; the inputs it has
// not taken are stepped on it again, unless its word is, to the bit, what was predicted at that input, as it is while
// the room agrees: the prediction from there on is then already right, and nothing is stepped again.

import { MESSAGES_BURST } from '../../../shared/rooms/tokenBucket.ts';
import { type Controls, type Probe, type Rules, sameBits } from '../rules/rules.ts';
import type { Sent } from './wire.ts';

/** The most inputs kept for the room to take: as many messages as the room takes from a socket at once, two seconds
 *  of ticks. A network that holds back what the page sends, while the room's word still comes, lets it through at
 *  once, a message for each input the room has not taken: no more than this, so the room never closes it as a flood.
 *  A tick past it is not played, no input made and nothing predicted, until the room takes some: an input let go
 *  unsent would leave a gap the room refuses, and one let go unanswered would leave the prediction short. */
export const WAITING_MOST = MESSAGES_BURST;
/** The most inputs one message carries: the newest, and those before it the room has not taken, so a message lost on
 *  a link that loses them costs nothing. The room passes over those it already has. */
export const SENT_MOST = 8;

/** An input kept, and the probe predicted after it: null while the room has not yet said where the probe is. */
interface Waiting extends Sent {
  after: Probe | null;
}

export class Prediction {
  private readonly rules: Rules;
  private sequence = 0;
  private waiting: Waiting[] = [];
  /** The room's last word, at the input it took last: a second at that input, as the room took nothing new, is checked
   *  against it, as those inputs are no longer kept. */
  private taken: Pick<Waiting, 'sequence' | 'after'> | null = null;
  /** The probe after the newest input, and after the one before it; null before the room first says where it is. */
  probe: Probe | null = null;
  previous: Probe | null = null;

  constructor(rules: Rules) {
    this.rules = rules;
  }

  /** Numbers one tick's input, from 1, made while the newest snapshot held is `seen`; predicts it and keeps it. The
   *  inputs to send, oldest first: the newest and up to `SENT_MOST - 1` before it. Null while `WAITING_MOST` wait. */
  next(controls: Controls, seen: number): readonly Sent[] | null {
    if (this.waiting.length >= WAITING_MOST) return null;
    // Stepped before it is numbered: rules that throw make no input, and leave no gap the room would refuse.
    const after = this.probe && this.rules.step(this.probe, controls);
    this.sequence += 1;
    [this.previous, this.probe] = [this.probe, after];
    this.waiting.push({ sequence: this.sequence, seen, controls, after });
    return this.waiting.slice(-SENT_MOST);
  }

  /** A tick that plays no input: the probe stands where it is, and is not drawn moving from where it was before. */
  stand(): void {
    this.previous = this.probe;
  }

  /** The room's word: the player's own probe as it stands after their input `acknowledged`. */
  heard(probe: Probe, acknowledged: number): void {
    const taken = this.waiting.findLast((input) => input.sequence <= acknowledged) ?? this.taken;
    const agreed = taken?.sequence === acknowledged && taken.after && sameBits(taken.after, probe);
    this.taken = { sequence: acknowledged, after: probe };
    this.waiting = this.waiting.filter((input) => input.sequence > acknowledged);
    if (agreed) return;
    let [now, before] = [probe, probe];
    for (const input of this.waiting) {
      before = now;
      now = this.rules.step(now, input.controls);
      input.after = now;
    }
    [this.previous, this.probe] = [before, now];
  }
}
