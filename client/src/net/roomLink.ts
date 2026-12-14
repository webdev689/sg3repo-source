// The room, as the game plays in it: the one way the game talks to its room, online or alone alike. Each tick's
// controls become an input, predicted and sent; each snapshot is made whole, corrects the prediction, and is held so
// that others are drawn between snapshots. Every join starts afresh: a new number, inputs from 1 again.

import { COURSE } from '../../../generated/messages/ts/walkerCourse.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { Line } from '../platform/words.ts';
import type { Combat, Fighter, Held } from '../rules/combat.ts';
import { placedAt } from '../rules/walker.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { DrawClock, bodiesAt } from './interpolation.ts';
import { LinkMeasure, type Measured } from './linkMeasure.ts';
import { Prediction } from './prediction.ts';
import { Smoothing } from './smoothing.ts';
import { SnapshotKeeper } from './snapshots.ts';
import { type Snapshot, type Welcome, dressBytes, inputsBytes } from './wire.ts';

/** What to draw: the player's own fighter (null until the room first says where it is) and everyone else's, by
 *  player, each with what its body reads as. */
export interface Drawn {
  readonly own: Fighter | null;
  readonly others: ReadonlyMap<number, Fighter>;
}

export interface RoomLink {
  /** Plays one room tick with `controls` held: an input numbered, predicted and sent. Nothing is played while the
   *  room is not joined, or has gone unheard too long; a room that let the player go as away, or that waits for the
   *  hidden tab to play, is joined again. Whether an input played: a tick that played none leaves `predicted` as the
   *  room's word last put it, whose arms' doings were shown when they were predicted. */
  tick(controls: Held): boolean;
  /** The player's own fighter after the last tick played, as predicted, exact: null until the room first says where
   *  it is. A new fighter each tick played, or as the room's word moves it. */
  readonly predicted: Fighter | null;
  /** What to draw `seconds` after the last frame, `share` of a tick past the last tick played: the player's own body
   *  between the last two ticks, a correction eased, and everyone else's between the room's snapshots. */
  drawn(seconds: number, share: number): Drawn;
  /** The link's lag and loss, for the readout. */
  readonly measured: Measured;
  /** What the player wears, as the page writes it: sent once the room is joined, each time it is joined again, and
   *  whenever it changes. The room passes it on to everyone else; empty sends nothing. */
  dress: string;
  /** Everyone else's dress, by player, as their page wrote it: none for one whose page has sent none yet. */
  readonly dresses: ReadonlyMap<number, string>;
  /** The browser says the network is back: a lost room is joined again at once, not after its wait. */
  networkBack(): void;
}

/** What the room says to the page: a line for the player, or that the page must reload for a new build. */
export interface Said {
  line(line: Line | null): void;
  outdated(): void;
}

/** One join's state: the player's number, the snapshots held, the prediction, the clock others are drawn by, the
 *  dress this room has been sent, and everyone else's. */
class Joined {
  readonly player: number;
  readonly tickHz: number;
  readonly keeper = new SnapshotKeeper();
  readonly prediction: Prediction;
  readonly others: DrawClock;
  dressSent = '';
  readonly dresses = new Map<number, string>();

  constructor(welcome: Welcome, combat: Combat) {
    [this.player, this.tickHz] = [welcome.player, welcome.tickHz];
    this.prediction = new Prediction(combat);
    this.others = new DrawClock(2 * welcome.snapshotEvery);
  }
}

const NOTHING: Drawn = { own: null, others: new Map() };
const NO_DRESSES: ReadonlyMap<number, string> = new Map();

class Link implements RoomLink {
  private readonly combat: Combat;
  private readonly clock: Clock;
  private readonly connection: Connection;
  private readonly measure = new LinkMeasure();
  private readonly smoothing = new Smoothing();
  private joined: Joined | null = null;
  dress = '';

  constructor(dial: Dial, combat: Combat, said: Said, clock: Clock) {
    [this.combat, this.clock] = [combat, clock];
    combat.setCourse(COURSE);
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

  get predicted(): Fighter | null {
    return this.joined?.prediction.body ?? null;
  }

  get dresses(): ReadonlyMap<number, string> {
    return this.joined?.dresses ?? NO_DRESSES;
  }

  networkBack(): void {
    this.connection.networkBack();
  }

  tick(controls: Held): boolean {
    this.connection.played();
    const joined = this.joined;
    if (!joined) return false;
    if (this.dress !== joined.dressSent && this.connection.canSend) {
      this.connection.send(dressBytes(this.dress));
      joined.dressSent = this.dress;
    }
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
    const newest = joined.keeper.newest;
    if (!newest) return { own, others: new Map() };
    const tick = joined.others.tickAt(newest.tick, seconds * joined.tickHz);
    return { own, others: bodiesAt(joined.keeper.held, tick, joined.player) };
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
    // Built on nothing, it holds every dress; else what changed since a snapshot taken already.
    if (snapshot.base === 0) joined.dresses.clear();
    for (const gone of snapshot.gone) joined.dresses.delete(gone);
    for (const [player, dress] of snapshot.dressed) joined.dresses.set(player, dress);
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
  return new Link(dial, combat, said, clock);
}
