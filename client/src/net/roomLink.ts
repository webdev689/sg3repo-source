// The room, as the game plays in it: the one way the game talks to its room, online or alone alike. Each tick's
// controls become an input, predicted and sent; each snapshot is made whole, corrects the prediction, and is held so
// that others are drawn between snapshots. Every join starts afresh: a new number, inputs from 1 again.

import { COURSE } from '../../../generated/messages/ts/walkerCourse.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { Line } from '../platform/words.ts';
import { type Body, type Held, type Walker, placedAt, placeOf } from '../rules/walker.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { DrawClock, bodiesAt } from './interpolation.ts';
import { LinkMeasure, type Measured } from './linkMeasure.ts';
import { Prediction } from './prediction.ts';
import { Smoothing } from './smoothing.ts';
import { SnapshotKeeper } from './snapshots.ts';
import { type Snapshot, type Welcome, inputsBytes } from './wire.ts';

/** What to draw: the player's own body (null until the room first says where it is) and everyone else's, by player,
 *  each with what it reads as. */
export interface Drawn {
  readonly own: Body | null;
  readonly others: ReadonlyMap<number, Body>;
}

export interface RoomLink {
  /** Plays one room tick with `controls` held: an input numbered, predicted and sent. Nothing is played while the
   *  room is not joined, or has gone unheard too long; a room that let the player go as away, or that waits for the
   *  hidden tab to play, is joined again. */
  tick(controls: Held): void;
  /** The player's own body after the last tick played, as predicted, exact: null until the room first says where it
   *  is. A new body each tick it moves, or the room's word moves it. */
  readonly predicted: Body | null;
  /** What to draw `seconds` after the last frame, `share` of a tick past the last tick played: the player's own body
   *  between the last two ticks, a correction eased, and everyone else's between the room's snapshots. */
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

  constructor(welcome: Welcome, walker: Walker) {
    [this.player, this.tickHz] = [welcome.player, welcome.tickHz];
    this.prediction = new Prediction(walker);
    this.others = new DrawClock(2 * welcome.snapshotEvery);
  }
}

const NOTHING: Drawn = { own: null, others: new Map() };

class Link implements RoomLink {
  private readonly walker: Walker;
  private readonly clock: Clock;
  private readonly connection: Connection;
  private readonly measure = new LinkMeasure();
  private readonly smoothing = new Smoothing();
  private joined: Joined | null = null;

  constructor(dial: Dial, walker: Walker, said: Said, clock: Clock) {
    [this.walker, this.clock] = [walker, clock];
    walker.setCourse(COURSE);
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

  get predicted(): Body | null {
    return this.joined?.prediction.body ?? null;
  }

  networkBack(): void {
    this.connection.networkBack();
  }

  tick(controls: Held): void {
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
    const { body, previous } = joined.prediction;
    const [to, from] = [body && placeOf(body), placeOf(previous ?? body ?? new Float64Array())];
    const between = (axis: 'x' | 'y' | 'z'): number => (to ? from[axis] + (to[axis] - from[axis]) * share : 0);
    const own =
      body && placedAt(body, { x: between('x') + offset.x, y: between('y') + offset.y, z: between('z') + offset.z });
    const newest = joined.keeper.newest;
    if (!newest) return { own, others: new Map() };
    const tick = joined.others.tickAt(newest.tick, seconds * joined.tickHz);
    return { own, others: bodiesAt(joined.keeper.held, tick, joined.player) };
  }

  private welcomed(welcome: Welcome): void {
    this.joined = new Joined(welcome, this.walker);
    this.measure.clear();
  }

  private heard(snapshot: Snapshot): void {
    const joined = this.joined;
    if (!joined) return;
    // What each body reads as is the walker's to fill in: the room sends a body's state alone.
    const bodies = new Map([...snapshot.bodies].map(([player, body]) => [player, this.walker.fill(body)]));
    const whole = joined.keeper.take({ ...snapshot, bodies });
    this.measure.snapshot(snapshot.acknowledged, whole !== null, this.clock.now());
    const own = whole?.bodies.get(joined.player);
    if (!own) return;
    const was = joined.prediction.body;
    joined.prediction.heard(own, snapshot.acknowledged);
    this.smoothing.moved(was, joined.prediction.body);
  }
}

/** Joins the room `dial` reaches, predicting with `walker`, whose course it sets to the room's, and tells the page
 *  what it should say through `said`. */
export function openRoomLink(dial: Dial, walker: Walker, said: Said, clock: Clock): RoomLink {
  return new Link(dial, walker, said, clock);
}
