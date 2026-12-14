// The room, as the game plays in it: the one way the game talks to its room, online or alone alike, on foot or in a
// ship. Each tick's controls become an input, predicted and sent; each snapshot is made whole, corrects the
// prediction, and is held so that others are drawn between snapshots. Every join starts afresh: a new number, inputs
// from 1 again.

import { CRAFT_FLOATS } from '../../../generated/messages/ts/flightLayout.ts';
import { COURSE } from '../../../generated/messages/ts/walkerCourse.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { Line } from '../platform/words.ts';
import { type Combat, type Held, sameBits } from '../rules/combat.ts';
import { type Flight, type Held as ShipHeld, sameWorld } from '../rules/flight.ts';
import { type Place, placedAt } from '../rules/walker.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { DrawClock, bodiesAt } from './interpolation.ts';
import { LinkMeasure, type Measured } from './linkMeasure.ts';
import { Prediction } from './prediction.ts';
import { Smoothing } from './smoothing.ts';
import { type Held as Whole, SnapshotKeeper } from './snapshots.ts';
import { type Sent, type Snapshot, type Welcome, dressBytes, inputsBytes, laidOver, shipInputsBytes } from './wire.ts';

/** A fighter, with what its body reads as; or, in a ship, its world, or another's craft. */
type State = Float64Array;

/** What to draw: the player's own fighter, or world (null until the room first says where it is), drawn `settle` off
 *  its rules' place by what is left of the room's corrections; and everyone else's fighter, or craft, by player. */
export interface Drawn {
  readonly own: State | null;
  readonly settle: Place;
  readonly others: ReadonlyMap<number, State>;
}

/** What a player rides in the room, as the link predicts, sends and draws it: a fighter on foot, or a ship. */
interface Ride<Controls> {
  step(state: State, held: Controls): State;
  /** Whether the room's word is, to the bit, what was predicted. */
  same(one: State, other: State): boolean;
  inputsBytes(inputs: readonly Sent<Controls>[]): Uint8Array<ArrayBuffer>;
  /** Everyone a snapshot shows riding this way, by player, made whole as the page draws them, `player` among them as
   *  the room's word on their own, laid over `base`, the snapshot it is built on: null when it cannot be. */
  shown(snapshot: Snapshot, base: Whole | null, player: number): ReadonlyMap<number, State> | null;
}

export interface RoomLink<Controls = Held> {
  /** Plays one room tick with `controls` held: an input numbered, predicted and sent. Nothing is played while the
   *  room is not joined, or has gone unheard too long; a room that let the player go as away, or that waits for the
   *  hidden tab to play, is joined again. Whether an input played: a tick that played none leaves `predicted` as the
   *  room's word last put it, whose arms' doings were shown when they were predicted. */
  tick(controls: Controls): boolean;
  /** The player's own fighter, or world, after the last tick played, as predicted, exact: null until the room first
   *  says where it is. A new one each tick played, or as the room's word moves it. */
  readonly predicted: State | null;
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
class Joined<Controls> {
  readonly player: number;
  readonly tickHz: number;
  readonly keeper = new SnapshotKeeper();
  readonly prediction: Prediction<Controls>;
  readonly others: DrawClock;
  dressSent = '';
  readonly dresses = new Map<number, string>();

  constructor(welcome: Welcome, ride: Ride<Controls>) {
    [this.player, this.tickHz] = [welcome.player, welcome.tickHz];
    this.prediction = new Prediction(ride, (one, other) => ride.same(one, other));
    this.others = new DrawClock(2 * welcome.snapshotEvery);
  }
}

const NOTHING: Drawn = { own: null, settle: { x: 0, y: 0, z: 0 }, others: new Map() };
const NO_DRESSES: ReadonlyMap<number, string> = new Map();

class Link<Controls> implements RoomLink<Controls> {
  private readonly ride: Ride<Controls>;
  private readonly clock: Clock;
  private readonly connection: Connection;
  private readonly measure = new LinkMeasure();
  private readonly smoothing = new Smoothing();
  private joined: Joined<Controls> | null = null;
  dress = '';

  constructor(dial: Dial, ride: Ride<Controls>, said: Said, clock: Clock) {
    [this.ride, this.clock] = [ride, clock];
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

  get predicted(): State | null {
    return this.joined?.prediction.body ?? null;
  }

  get dresses(): ReadonlyMap<number, string> {
    return this.joined?.dresses ?? NO_DRESSES;
  }

  networkBack(): void {
    this.connection.networkBack();
  }

  tick(controls: Controls): boolean {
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
    this.connection.send(this.ride.inputsBytes(inputs));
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
    this.joined = new Joined(welcome, this.ride);
    this.measure.clear();
  }

  private heard(snapshot: Snapshot): void {
    const joined = this.joined;
    if (!joined) return;
    const base = joined.keeper.builtOn(snapshot.base);
    const bodies = base === undefined ? null : this.ride.shown(snapshot, base, joined.player);
    const whole = bodies && joined.keeper.take({ ...snapshot, bodies });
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

/** Joins the room `dial` reaches on foot, predicting with `combat`, whose course it sets to the room's, and tells the
 *  page what it should say through `said`. */
export function openRoomLink(dial: Dial, combat: Combat, said: Said, clock: Clock): RoomLink {
  combat.setCourse(COURSE);
  const walking: Ride<Held> = {
    step: (fighter, held) => combat.step(fighter, held),
    same: sameBits,
    inputsBytes,
    // What each body reads as is combat's to fill in: the room sends a fighter's state alone.
    shown: (snapshot) => new Map([...snapshot.bodies].map(([player, fighter]) => [player, combat.fill(fighter)])),
  };
  return new Link(dial, walking, said, clock);
}

/** Joins the room `dial` reaches in a ship, predicting its world with `flight`: the room steps it, its drones and its
 *  shots as the page does, and sends what changed in it since the snapshot it is built on, and others' crafts as they
 *  change. */
export function openShipLink(dial: Dial, flight: Flight, said: Said, clock: Clock): RoomLink<ShipHeld> {
  const flying: Ride<ShipHeld> = {
    step: (world, held) => flight.step(world, held),
    same: sameWorld,
    inputsBytes: shipInputsBytes,
    shown: (snapshot, base, player) => {
      const held = base?.bodies.get(player);
      const own = snapshot.world ?? (held && snapshot.changes && laidOver(held, snapshot.changes));
      if (!own) return null;
      const shown = new Map([...snapshot.crafts, [player, own]]);
      for (const [other, changes] of snapshot.craftChanges) {
        const was = base?.bodies.get(other);
        if (!was) return null;
        shown.set(other, laidOver(was, changes, CRAFT_FLOATS));
      }
      return shown;
    },
  };
  return new Link(dial, flying, said, clock);
}
