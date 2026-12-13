// The player's own probe, predicted: each tick's input is numbered, stepped at once by the same rules the room runs,
// sent, and kept until the room takes it. The room's word is the truth at the input it last took; the inputs it has
// not taken are stepped on it again, unless its word is, to the bit, what was predicted at that input, as it is while
// the room agrees: the prediction from there on is then already right, and nothing is stepped again.

import { type Controls, NO_CONTROLS, type Probe, type Rules, sameBits } from '../rules/rules.ts';
import type { Sent } from './wire.ts';

/** The most inputs kept for the room to take: two seconds of ticks. A tick past it is not played, no input made and
 *  nothing predicted, until the room takes some: an input let go unsent would leave a gap the room refuses, and one
 *  let go unanswered would leave the prediction short of what the room still plays. */
export const WAITING_MOST = 120;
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
  /** Whether the room holds the player's inputs, playing each as no control, as its last word said. */
  private held = false;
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
    this.sequence += 1;
    const after = this.probe && this.rules.step(this.probe, this.held ? NO_CONTROLS : controls);
    [this.previous, this.probe] = [this.probe, after];
    this.waiting.push({ sequence: this.sequence, seen, controls, after });
    return this.waiting.slice(-SENT_MOST);
  }

  /** The room's word: the player's own probe as it stands after their input `acknowledged`, and whether it holds
   *  their inputs. A change of hold steps the inputs not taken again too, as the room plays them otherwise. */
  heard(probe: Probe, acknowledged: number, held: boolean): void {
    const taken = this.waiting.findLast((input) => input.sequence <= acknowledged);
    const agreed = taken?.after && sameBits(taken.after, probe) && held === this.held;
    this.waiting = this.waiting.filter((input) => input.sequence > acknowledged);
    this.held = held;
    if (agreed) return;
    let [now, before] = [probe, probe];
    for (const input of this.waiting) {
      before = now;
      now = this.rules.step(now, held ? NO_CONTROLS : input.controls);
      input.after = now;
    }
    [this.previous, this.probe] = [before, now];
  }
}
