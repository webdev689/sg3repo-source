// The player's own fighter, or ship, predicted: each tick's input is stepped at once by the same rules the room runs
// (combat, its body and its arms; or the flight, the ship's whole world), numbered, sent, and kept until the room
// takes it. The room's word is the truth at the input it last
// took; the inputs it has not taken are stepped on it again, unless its word is, to the bit, what was predicted at that
// input, as it is while the room agrees: the prediction from there on is then already right, and nothing is stepped
// again.

import { MESSAGES_BURST } from '../../../shared/rooms/tokenBucket.ts';
import { type Held, sameBits } from '../rules/combat.ts';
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

/** A fighter, or a ship's world: numbers in its rules' layout. */
type State = Float64Array;

/** An input kept, and the fighter or world predicted after it: null while the room has not yet said where it is. */
interface Waiting<Controls> extends Sent<Controls> {
  after: State | null;
}

/** The rules a prediction steps by, as the room does: combat's, or the flight's. */
export interface Stepper<Controls> {
  step(state: State, held: Controls): State;
}

export class Prediction<Controls = Held> {
  private readonly rules: Stepper<Controls>;
  private readonly same: (one: State, other: State) => boolean;
  private sequence = 0;
  private waiting: Waiting<Controls>[] = [];
  /** The room's last word, at the input it took last: a second at that input, as the room took nothing new, is checked
   *  against it, as those inputs are no longer kept. */
  private taken: Pick<Waiting<Controls>, 'sequence' | 'after'> | null = null;
  /** The fighter or world after the newest input, and after the one before it; null before the room first says where
   *  it is. */
  body: State | null = null;
  previous: State | null = null;

  /** Predicts with `rules` (combat, on the course the room steps fighters on, or the flight), the room's word agreeing
   *  when `same` finds it so: a fighter's state, or all of a world the room sends. */
  constructor(rules: Stepper<Controls>, same: (one: State, other: State) => boolean = sameBits) {
    [this.rules, this.same] = [rules, same];
  }

  /** Numbers one tick's input, from 1, made while the newest snapshot held is `seen`; predicts it and keeps it. The
   *  inputs to send, oldest first: the newest and up to `SENT_MOST - 1` before it. Null while `WAITING_MOST` wait. */
  next(controls: Controls, seen: number): readonly Sent<Controls>[] | null {
    if (this.waiting.length >= WAITING_MOST) return null;
    // Stepped before it is numbered: a step that throws makes no input, and leaves no gap the room would refuse.
    const after = this.body && this.rules.step(this.body, controls);
    this.sequence += 1;
    [this.previous, this.body] = [this.body, after];
    this.waiting.push({ sequence: this.sequence, seen, controls, after });
    return this.waiting.slice(-SENT_MOST);
  }

  /** A tick that plays no input: the body stands where it is, and is not drawn moving from where it was before. */
  stand(): void {
    this.previous = this.body;
  }

  /** The room's word: the player's own fighter, or world, as it stands after their input `acknowledged`. Whether it
   *  agrees goes by what the room sends alone: nothing of what a body reads as, what the arms did or what hit. */
  heard(body: State, acknowledged: number): void {
    const taken = this.waiting.findLast((input) => input.sequence <= acknowledged) ?? this.taken;
    const agreed = taken?.sequence === acknowledged && taken.after && this.same(taken.after, body);
    this.taken = { sequence: acknowledged, after: body };
    this.waiting = this.waiting.filter((input) => input.sequence > acknowledged);
    if (agreed) return;
    let [now, before] = [body, body];
    for (const input of this.waiting) {
      before = now;
      now = this.rules.step(now, input.controls);
      input.after = now;
    }
    [this.previous, this.body] = [before, now];
  }
}
