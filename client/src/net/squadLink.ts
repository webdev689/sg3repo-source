// The room a mission is planned, mustered for and flown in: the player's Company's, or their own where they are in
// none. At the galaxy console and at the pads the page says who the player takes and whether they are ready, and hears
// the same of the rest, as it does wherever else a player in a Company is. On a mission it plays the run of it the
// room gave everyone (`rules/company.ts`), telling the room each turn of its commander's and told what everyone did. A
// link lost on the way is joined again, and the run goes on from where the room has it.

import type { Clock } from '../../../shared/rooms/clock.ts';
import {
  destinationOf,
  type FlownGround,
  markOf,
  type Rally,
  type Say,
  SILENT,
  type Start,
  type Where,
} from '../../../shared/rooms/rally.ts';
import type { Line } from '../platform/words.ts';
import type { SharedMission } from '../rules/company.ts';
import type { MissionInput } from '../rules/input.ts';
import type { MissionOptions } from '../rules/mission.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import type { Grounded, Rallying, Taken } from './squadWire.ts';
import { sayBytes, turnsBytes } from './squadWire.ts';

/** How long the page says nothing new before it says again that it is there, milliseconds. */
const SAY_MS = 1000;
/** How many times a run that came out otherwise than the room's is begun again before the player is let go: a page that
 *  always makes something else of what everyone did would only start over for ever. */
const AGAIN_MOST = 2;

/** How it stands with the room: heard, lost for now and being joined again, or done with the player's mission. */
export type LinkState = 'joined' | 'rejoining' | 'over';

/** A mission the page is on or on its way to, and its run once it has the ground. */
interface Flown {
  readonly start: Start;
  readonly seat: number;
  rules?: SharedMission;
  ground?: FlownGround;
  again: number;
}

export class SquadLink {
  /** Who is there as the room last told of them; null until it has, and while the link is lost. */
  rally: Rally | null = null;
  /** The line the player reads about the link, null while there is nothing to say. */
  line: Line | null = null;
  private readonly dial: Dial;
  private readonly clock: Clock;
  private readonly options: () => MissionOptions;
  private connection: Connection | null = null;
  private say = SILENT;
  /** What the room was last told, and when; empty on a new link. */
  private told = '';
  private toldAt = -Infinity;
  private flown: Flown | null = null;
  /** The room has said how far it has the player's turns, on this link. */
  private followed = false;
  private ended = false;
  /** The player only hears how the rest stand, from elsewhere. */
  private away = false;

  private readonly warn: () => void;
  constructor(dial: Dial, clock: Clock, options: () => MissionOptions, warn: () => void = () => undefined) {
    this.warn = warn;
    [this.dial, this.clock, this.options] = [dial, clock, options];
  }

  /** The player plans a mission at the console or stands ready at the pads: joins the room, and says what they have to,
   *  each time it is asked. */
  musters(where: 'console' | 'pads', say: Omit<Say, 'at' | 'down'>): void {
    // The room reads a crew as its commander joins, and theirs may have changed since they did from elsewhere.
    if (this.away) this.leave();
    if (!this.connection) this.join();
    [this.flown, this.ended] = [null, false];
    this.say = { ...say, at: where, down: null };
    this.speak();
  }

  /** The player is elsewhere aboard or in the city, each frame: hears how the rest stand, and says what they set for
   *  the mission. One the room has let go for good hears nothing more until they leave it. */
  watches(where: Exclude<Where, 'console' | 'pads'>, set: Pick<Say, 'flight' | 'locked' | 'squad' | 'mark'>): void {
    if (this.ended) return;
    if (!this.connection) this.join();
    [this.away, this.say] = [true, { ...SILENT, at: where, ...set }];
  }

  /** The player goes down to the mission the room began, or back to it, in the seat it keeps them. */
  bound(start: Start): void {
    const seat = this.rally?.seat;
    if (seat === undefined || seat === null) throw new Error('no seat on that mission');
    [this.flown, this.followed, this.ended] = [{ start, seat, again: 0 }, false, false];
    this.say = { ...SILENT, down: { mission: start.number, ground: '', from: 0 } };
    this.speak();
  }

  /** The player lands, on ground the page made for it: `rules` plays the mission on from where the room has it. */
  lands(rules: SharedMission, ground: FlownGround): void {
    if (!this.flown) throw new Error('no mission to land on');
    this.flown.rules = rules;
    this.begins(ground);
  }

  /** A tick of the player's on the mission, told to the room. */
  tick(input: MissionInput): void {
    const { rules } = this.flown ?? {};
    if (!rules) return;
    const turns = rules.tick(input);
    // Before the room has said how far it has them, a turn sent would leave out those it missed.
    if (turns.length && this.followed) this.connection?.send(turnsBytes(turns));
  }

  /** Send once to the current Company. Never keep this in the heartbeat or retry it in another room.
   * Keep the current say as the envelope so older rooms that ignore the extension see no change. */
  beacon(destination: string): boolean {
    if (
      !this.connection?.canSend ||
      this.state !== 'joined' ||
      !this.rally ||
      this.rally.commanders.length < 2 ||
      this.flown ||
      this.say.at !== 'vessel' ||
      !destinationOf(destination)
    )
      return false;
    this.connection.send(sayBytes({ ...this.say, beacon: destination }));
    return true;
  }

  /** Only a pad press can make the request. A heartbeat or reconnect cannot repeat it. */
  reinforce(): string | null {
    const receipt = this.rally?.start?.receipt;
    if (!receipt || !this.rally?.canRelieve || !this.connection?.canSend || this.flown || this.ended) return null;
    this.connection.send(sayBytes({ ...this.say, relieve: receipt }));
    return receipt;
  }

  /** Each frame, at the pads and on the mission. */
  frame(): void {
    this.connection?.played();
    this.speak();
  }

  get state(): LinkState {
    return this.ended ? 'over' : this.rally ? 'joined' : 'rejoining';
  }

  /** Whether the player has been paid for the mission they were on. */
  get paid(): boolean {
    const start = this.flown?.start;
    if (!start || !this.rally) return false;
    return start.receipt ? this.rally.paidReceipt === start.receipt : this.rally.paid >= start.number;
  }

  get outOfStep(): boolean {
    return (this.flown?.again ?? 0) > AGAIN_MOST;
  }

  networkBack(): void {
    this.connection?.networkBack();
  }

  /** The player comes back from the mission by their own choice, and has yet to be paid for it. */
  returns(): void {
    // Joined again, the link follows it no more.
    delete this.flown?.rules;
    this.say = SILENT;
    this.speak();
  }

  /** The player is neither at the pads nor on a mission any more. */
  leave(): void {
    this.connection?.close();
    [this.connection, this.flown, this.rally, this.line, this.say, this.told] = [null, null, null, null, SILENT, ''];
    [this.ended, this.away] = [false, false];
  }

  /** Begins the page's run of the mission, for the room to bring on to where it is. */
  private begins(ground: FlownGround): void {
    const { rules, start, seat } = this.flown!;
    rules!.join(ground, start.manifest, start.seed, seat);
    this.flown!.ground = ground;
    this.follows();
  }

  /** Asks the room for the mission from where the page's run of it is. */
  private follows(): void {
    const { start, rules, ground } = this.flown!;
    this.followed = false;
    this.say = { ...SILENT, down: { mission: start.number, ground: markOf(ground!), from: rules!.wants() } };
    this.told = '';
    this.speak();
  }

  private speak(): void {
    const connection = this.connection;
    // On a mission the room is asked for what is missing, which waits for it to have the player again.
    if (!connection?.canSend || (this.flown && !this.rally)) return;
    const [now, json] = [this.clock.now(), JSON.stringify(this.say)];
    if (json === this.told && now - this.toldAt < SAY_MS) return;
    [this.told, this.toldAt] = [json, now];
    connection.send(sayBytes(this.say));
  }

  private hear(said: Rallying | Grounded | Taken): void {
    if (said.kind === 'rally') return this.rallied(said.rally);
    const { rules } = this.flown ?? {};
    if (!rules) return;
    if (said.kind === 'ground') return this.begins(said.ground);
    if (!this.followed) rules.joined(said.received);
    this.followed = true;
    if (said.stretches.every((stretch) => rules.hear(stretch))) return;
    // It came out otherwise than the room's: it is begun again, on a link of its own.
    this.ended = ++this.flown!.again > AGAIN_MOST;
    if (this.ended) return;
    console.error('The shared mission came out otherwise than the room has it, and is begun again.');
    const { start, seat, ground } = this.flown!;
    rules.join(ground!, start.manifest, start.seed, seat);
    this.warn();
    this.connection?.joinAgain('disagreed');
  }

  private rallied(rally: Rally): void {
    const back = !this.rally;
    this.rally = rally;
    if (!this.flown) return;
    const { start, seat, rules } = this.flown;
    // A room that was let go and opened anew numbers its missions from the first again.
    this.ended ||=
      rally.start?.number !== start.number ||
      rally.start.seed !== start.seed ||
      rally.start.receipt !== start.receipt ||
      rally.seat !== seat;
    if (back && rules && !this.ended) this.follows();
  }

  private join(): void {
    this.connection = new Connection(
      this.dial,
      {
        welcomed: () => {
          this.told = '';
        },
        squad: (said) => this.hear(said),
        options: this.options,
        said: (line, ends) => {
          this.line = line;
          if (line) [this.rally, this.told] = [null, ''];
          if (ends) this.ended = true;
        },
        outdated: () => {
          [this.line, this.ended] = ['updated', true];
        },
      },
      this.clock,
    );
  }
}
