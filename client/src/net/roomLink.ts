// The room, as the game plays in it: the one way the game talks to its room, online or alone alike. Each tick's
// controls become an input, predicted and sent; each snapshot is made whole, corrects the
// prediction, and is held so that others are drawn between snapshots. Every join starts afresh: a new number, inputs
// from 1 again.

import { COURSE } from '../../../generated/messages/ts/walkerCourse.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { Line } from '../platform/words.ts';
import { type Combat, type Held, sameBits } from '../rules/combat.ts';
import { type Place, placedAt } from '../rules/walker.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { DrawClock, bodiesAt } from './interpolation.ts';
import { LinkMeasure, type Measured } from './linkMeasure.ts';
import { Prediction } from './prediction.ts';
import { Smoothing } from './smoothing.ts';
import { SnapshotKeeper } from './snapshots.ts';
import { type Snapshot, type Welcome, inputsBytes } from './wire.ts';

/** A fighter, with what its body reads as. */
type Fighting = Float64Array;

/** What to draw: the player's own fighter (null until the room first says where it is), drawn `settle` off its rules'
 *  place by what is left of the room's corrections; and everyone else's fighter, by player. */
export interface Drawn {
  readonly own: Fighting | null;
  readonly settle: Place;
  readonly others: ReadonlyMap<number, Fighting>;
}

export interface RoomLink {
  /** Plays one room tick with `controls` held: an input numbered, predicted and sent. Nothing is played while the
   *  room is not joined, or has gone unheard too long; a room that let the player go as away, or that waits for the
   *  hidden tab to play, is joined again. Whether an input played: a tick that played none leaves `predicted` as the
   *  room's word last put it, whose arms' doings were shown when they were predicted. */
  tick(controls: Held): boolean;
  /** The player's own fighter after the last tick played, as predicted, exact: null until the room first
   *  says where it is. A new one each tick played, or as the room's word moves it. */
  readonly predicted: Fighting | null;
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

/** One join's state: the player's number, the snapshots held, the prediction and the clock others are drawn by. */
class Joined {
  readonly player: number;
  readonly tickHz: number;
  readonly keeper = new SnapshotKeeper();
  readonly prediction: Prediction;
  readonly others: DrawClock;

  constructor(welcome: Welcome, combat: Combat) {
    [this.player, this.tickHz] = [welcome.player, welcome.tickHz];
    this.prediction = new Prediction(combat, sameBits);
    this.others = new DrawClock(2 * welcome.snapshotEvery);
  }
}

const NOTHING: Drawn = { own: null, settle: { x: 0, y: 0, z: 0 }, others: new Map() };

class Link implements RoomLink {
  private readonly combat: Combat;
  private readonly clock: Clock;
  private readonly connection: Connection;
  private readonly measure = new LinkMeasure();
  private readonly smoothing = new Smoothing();
  private joined: Joined | null = null;

  constructor(dial: Dial, combat: Combat, said: Said, clock: Clock) {
    [this.combat, this.clock] = [combat, clock];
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

  get predicted(): Fighting | null {
    return this.joined?.prediction.body ?? null;
  }

  networkBack(): void {
    this.connection.networkBack();
  }

  tick(controls: Held): boolean {
    this.connection.played();
    const joined = this.joined;
    if (!joined) return false;
    this.smoothing.ticked();
    const inputs = this.connection.canSend && joined.prediction.next(controls, joined.keeper.newest?.tick ?? 0);
    if (!inputs) {
      joined.prediction.stand();
      return false;
    }
    const newest = inputs.at(-1);
    if (!newest) return false;
    this.connection.send(inputsBytes(inputs));
    this.measure.sent(newest.sequence, this.clock.now());
    return true;
  }

  drawn(seconds: number, share: number): Drawn {
    const joined = this.joined;
    if (!joined) return NOTHING;
    const { body } = joined.prediction;
    const place = this.smoothing.drawnAt(joined.prediction, share, seconds);
    const own = body && place && placedAt(body, place);
    const { settle } = this.smoothing;
    const newest = joined.keeper.newest;
    if (!newest) return { own, settle, others: new Map() };
    const tick = joined.others.tickAt(newest.tick, seconds * joined.tickHz);
    return { own, settle, others: bodiesAt(joined.keeper.held, tick, joined.player) };
  }

  private welcomed(welcome: Welcome): void {
    this.joined = new Joined(welcome, this.combat);
    this.measure.clear();
  }

  private heard(snapshot: Snapshot): void {
    const joined = this.joined;
    if (!joined) return;
    // What each body reads as is combat's to fill in: the room sends a fighter's state alone.
    const bodies = new Map([...snapshot.bodies].map(([player, fighter]) => [player, this.combat.fill(fighter)]));
    const whole = joined.keeper.take({ ...snapshot, bodies });
    this.measure.snapshot(snapshot.acknowledged, whole !== null, this.clock.now());
    if (!whole) return;
    const own = whole.bodies.get(joined.player);
    if (!own) return;
    const { body, previous } = joined.prediction;
    joined.prediction.heard(own, snapshot.acknowledged);
    this.smoothing.moved({ body, previous }, joined.prediction);
  }
}

/** Joins the room `dial` reaches, predicting with `combat`, whose course it sets to the room's, and tells the page
 *  what it should say through `said`. */
export function openRoomLink(dial: Dial, combat: Combat, said: Said, clock: Clock): RoomLink {
  combat.setCourse(COURSE);
  return new Link(dial, combat, said, clock);
}
