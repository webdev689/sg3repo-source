// The room, as the game plays the mission in it: the one way the game talks to its room, online or alone alike. The
// page steps its own run and hands each tick's input here with its run's fingerprint after it; each is numbered and
// sent, with those before it the room has not answered for yet. The room steps its own run with the same inputs,
// answers with its fingerprint, and closes the player where the two came out apart, to join again from its file.
// Every join starts afresh: the welcome says what the room made the player's run from, the page makes its own anew
// from that, and inputs are numbered from 1 again.

import type { Clock } from '../../../shared/rooms/clock.ts';
import { INPUTS_MOST } from '../../../generated/messages/ts/rules.ts';
import type { Line } from '../platform/words.ts';
import type { MissionInput } from '../rules/input.ts';
import type { MissionOptions } from '../rules/mission.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { LinkMeasure, type Measured } from './linkMeasure.ts';
import { Pace } from './pace.ts';
import { type Sent, type Stepped, type Welcome, inputsBytes } from './wire.ts';

/** What the room made the player's run from: the file it resumes (`null` for none), the seed, and the settings its
 *  join carried, which the player may have changed since. */
export interface MissionStart {
  readonly saved: string | null;
  readonly seed: number;
  readonly options: MissionOptions;
}

export interface MissionLink {
  /** `started` hears each welcome: the first, and each after a rejoin. The page makes its run anew from it, before it
   *  hands in its next input. One that comes after the first welcome hears that at once. */
  onStart(started: (start: MissionStart) => void): void;
  /** One tick's input, as the page stepped its own run with it, and that run's fingerprint after it. Each is sent
   *  while the room is joined and heard; one the game cannot send once joined is a room lost, joined again after
   *  its wait, as the two runs would part. A room that let the player go as away, or that waits for the hidden tab
   *  to play, is joined again. */
  ticked(input: MissionInput, fingerprint: bigint): void;
  /** Whether the page plays one tick fewer now, as the room's answers show its inputs waiting there: a page whose
   *  clock runs fast keeps to the room's, rather than have inputs let go. True once each time they show it. */
  holdBack(): boolean;
  /** The link's lag, for the readout. */
  readonly measured: Measured;
  /** Whether the room has answered for everything the player asked of it, such as a purchase. */
  readonly settled: boolean;
  /** The page's network came back: rejoin now rather than at the next wait's end. */
  networkBack(): void;
  /** The player signed in to another account (`AccountLink.signIn`), or chose another commander
   *  (`CommanderFiles.play`): leave the room and join again at once as them, so the room loads their file (heard by
   *  `onStart`). */
  rejoin(): void;
}

/** What the room says to the page: a line for the player, which `ends` the play here where the room is lost for good,
 *  or that the page must reload for a new build. */
export interface Said {
  line(line: Line | null, ends?: boolean): void;
  outdated(): void;
}

class Link implements MissionLink {
  private readonly clock: Clock;
  private readonly connection: Connection;
  private readonly measure = new LinkMeasure();
  private readonly pace = new Pace();
  /** The settings the player's run has now: those it was opened with, then each an input's acts set. */
  private options: MissionOptions;
  private started: ((start: MissionStart) => void) | null = null;
  private start: MissionStart | null = null;
  /** The last number given since the welcome, and the inputs sent the room has not answered for, oldest first. */
  private sequence = 0;
  private unanswered: Sent[] = [];
  /** The number of the last input that asked something, past any where it could not be sent, and the last answered. */
  private asked = 0;
  private heard = 0;

  constructor(dial: Dial, options: MissionOptions, said: Said, clock: Clock) {
    [this.options, this.clock] = [options, clock];
    this.connection = new Connection(
      dial,
      {
        welcomed: (welcome, options) => this.welcomed(welcome, options),
        stepped: (stepped) => this.answered(stepped),
        options: () => this.options,
        said: (line, ends) => said.line(line, ends),
        outdated: () => said.outdated(),
      },
      clock,
    );
  }

  get measured(): Measured {
    return this.measure.measured;
  }

  get settled(): boolean {
    return this.asked <= this.heard;
  }

  onStart(started: (start: MissionStart) => void): void {
    this.started = started;
    if (this.start) started(this.start);
  }

  ticked(input: MissionInput, fingerprint: bigint): void {
    this.connection.played();
    for (const act of input.acts ?? []) if (typeof act === 'object' && 'options' in act) this.options = act.options;
    if (input.acts?.length) this.asked = this.connection.canSend ? this.sequence + 1 : Infinity;
    if (!this.connection.canSend) return this.connection.lose();
    const sent: Sent = { sequence: ++this.sequence, fingerprint, input };
    this.unanswered = [...this.unanswered.slice(1 - INPUTS_MOST), sent];
    this.connection.send(inputsBytes(this.unanswered));
    this.measure.sent(sent.sequence, this.clock.now());
  }

  holdBack(): boolean {
    return this.pace.holdBack();
  }

  networkBack(): void {
    this.connection.networkBack();
  }

  rejoin(): void {
    this.connection.joinAgain();
  }

  private welcomed(welcome: Welcome, options: MissionOptions): void {
    [this.sequence, this.unanswered, this.asked, this.heard] = [0, [], 0, 0];
    this.measure.clear();
    this.pace.clear();
    this.options = options;
    this.start = { saved: welcome.saved, seed: welcome.seed, options };
    this.started?.(this.start);
  }

  private answered(stepped: Stepped): void {
    const lag = this.measure.answer(stepped.sequence, this.clock.now());
    if (lag !== null) this.pace.answered(lag);
    this.heard = stepped.sequence;
    this.unanswered = this.unanswered.filter(({ sequence }) => sequence > stepped.sequence);
  }
}

/** Joins the room `dial` reaches with `options`, saying its lines through `said`, timed by `clock`. */
export function openMissionLink(dial: Dial, options: MissionOptions, said: Said, clock: Clock): MissionLink {
  return new Link(dial, options, said, clock);
}
