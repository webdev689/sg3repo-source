// The room, as the game plays in it: the one way the game talks to its room, online or alone alike. Each tick's
// controls become an input, predicted and sent; each snapshot is made whole, corrects the prediction, and is held so
// that others are drawn between snapshots. Every join starts afresh: a new number, inputs from 1 again.

import type { Clock } from '../../../shared/rooms/clock.ts';
import type { Line } from '../platform/words.ts';
import { type Controls, type Place, type Rules, placeOf } from '../rules/rules.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { DrawClock, placesAt } from './interpolation.ts';
import { LinkMeasure, type Measured } from './linkMeasure.ts';
import { Prediction } from './prediction.ts';
import { Smoothing } from './smoothing.ts';
import { SnapshotKeeper } from './snapshots.ts';
import { type Snapshot, type Welcome, inputsBytes } from './wire.ts';

/** What to draw: the player's own probe (null until the room first says where it is) and everyone else's. */
export interface Drawn {
  readonly own: Place | null;
  readonly others: readonly Place[];
}

export interface RoomLink {
  /** Plays one room tick with `controls` held: an input numbered, predicted and sent. Nothing is played while the
   *  room is not joined, or has gone unheard too long; a room that let the player go as away, or that waits for the
   *  hidden tab to play, is joined again. */
  tick(controls: Controls): void;
  /** What to draw `seconds` after the last frame, `share` of a tick past the last tick played. */
  drawn(seconds: number, share: number): Drawn;
  /** The link's lag and loss, for the readout. */
  readonly measured: Measured;
  /** The browser says the network is back: a lost room is joined again at once, not after its wait. */
  networkBack(): void;
}

/** What the room says to the page: a line for the player, or that the page must reload for a new build. */
export interface Said {
  line(line: Line | null): void;
  outdated(): void;
}

/** One join's state: the player's number, the snapshots held, the prediction, and the clock others are drawn by. */
class Joined {
  readonly player: number;
  readonly tickHz: number;
  readonly keeper = new SnapshotKeeper();
  readonly prediction: Prediction;
  readonly others: DrawClock;

  constructor(welcome: Welcome, rules: Rules) {
    [this.player, this.tickHz] = [welcome.player, welcome.tickHz];
    this.prediction = new Prediction(rules);
    this.others = new DrawClock(2 * welcome.snapshotEvery);
  }
}

const NOTHING: Drawn = { own: null, others: [] };

class Link implements RoomLink {
  private readonly rules: Rules;
  private readonly clock: Clock;
  private readonly connection: Connection;
  private readonly measure = new LinkMeasure();
  private readonly smoothing = new Smoothing();
  private joined: Joined | null = null;

  constructor(dial: Dial, rules: Rules, said: Said, clock: Clock) {
    [this.rules, this.clock] = [rules, clock];
    this.connection = new Connection(
      dial,
      {
        welcomed: (welcome) => this.welcomed(welcome),
        snapshot: (snapshot) => this.heard(snapshot),
        said: (line) => said.line(line),
        outdated: () => said.outdated(),
      },
      clock,
    );
  }

  get measured(): Measured {
    return this.measure.measured;
  }

  networkBack(): void {
    this.connection.networkBack();
  }

  tick(controls: Controls): void {
    this.connection.played();
    const joined = this.joined;
    if (!joined) return;
    const inputs = this.connection.canSend && joined.prediction.next(controls, joined.keeper.newest?.tick ?? 0);
    if (!inputs) {
      joined.prediction.stand();
      return;
    }
    const newest = inputs.at(-1);
    if (!newest) return;
    this.connection.send(inputsBytes(inputs));
    this.measure.sent(newest.sequence, this.clock.now());
  }

  drawn(seconds: number, share: number): Drawn {
    const joined = this.joined;
    if (!joined) return NOTHING;
    const offset = this.smoothing.eased(seconds);
    const { probe, previous } = joined.prediction;
    const [to, from] = [probe && placeOf(probe), previous && placeOf(previous)];
    const between = to && from ? { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share } : to;
    const own = between && { x: between.x + offset.x, y: between.y + offset.y };
    const newest = joined.keeper.newest;
    if (!newest) return { own, others: [] };
    const tick = joined.others.tickAt(newest.tick, seconds * joined.tickHz);
    return { own, others: placesAt(joined.keeper.held, tick, joined.player) };
  }

  private welcomed(welcome: Welcome): void {
    this.joined = new Joined(welcome, this.rules);
    this.measure.clear();
  }

  private heard(snapshot: Snapshot): void {
    const joined = this.joined;
    if (!joined) return;
    const whole = joined.keeper.take(snapshot);
    this.measure.snapshot(snapshot.acknowledged, whole !== null, this.clock.now());
    const own = whole?.bodies.get(joined.player);
    if (!own) return;
    const was = joined.prediction.probe;
    joined.prediction.heard(own, snapshot.acknowledged);
    this.smoothing.moved(was, joined.prediction.probe);
  }
}

/** Joins the room `dial` reaches, playing by `rules`, and tells the page what it should say through `said`. */
export function openRoomLink(dial: Dial, rules: Rules, said: Said, clock: Clock): RoomLink {
  return new Link(dial, rules, said, clock);
}
