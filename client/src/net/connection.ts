// The game's hold on its room, online or alone: it joins, checks the room's welcome, hands on its answers, and sends
// the player's inputs once welcomed. When the room closes the channel it reads why, from the rooms' own table of
// closes, and tells the player in a line: it joins again by itself after a wait that grows with each try (online, at
// the tab's next tick once the wait is over, so a hidden tab waits to be shown), at once after the room disagreed
// with the page, or once the player plays again after being let go as away, unless joining again would only be turned
// away again, or the page must reload to take a new build.

import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import type { Line } from '../platform/words.ts';
import type { MissionOptions } from '../rules/mission.ts';
import { type Channel, type Dial, Unreached } from './channels.ts';
import type { Grounded, Rallying, Taken } from './squadWire.ts';
import { type Everyone, type Stepped, type Welcome, readFromRoom } from './wire.ts';

/** How long the room may say nothing before its channel is taken for dead and let go, milliseconds, from the moment
 *  it is opened: answers come thirty times a second, and a network gone silent (a tunnel, a lift) can leave a
 *  socket open long after, or one never answer. */
export const QUIET_DROP_MS = 5000;
// A delayed game worker may still have a reply queued. Allow one turn of grace, even on an online socket.
const LATE_MS = 100;
const DRAIN_MS = 1000;
/** How long a join must hold before the waits between tries start over, milliseconds: a room that welcomes the player
 *  and soon closes again is tried ever more slowly, not every second. */
export const HELD_MS = 60_000;
/** The most messages sent since the room was last heard, near two seconds' of them: past it the game sends nothing,
 *  as a network gone silent both ways would hand the room a bunch past what it takes at once (`MESSAGES_BURST`, and
 *  the room's own limit on inputs waiting), and the room is taken for lost. Joining again costs the player what they
 *  did since their last save, so a shorter silence is played through. */
export const UNHEARD_MOST = 110;
/** How long since its last tick a tab still counts as played in, milliseconds: a tab shown plays one a frame, so a
 *  quarter second without one is a hidden tab, and a shown tab that skipped frames waits only for its next. */
export const PLAYING_MS = 250;

/** Seconds before the next try to join, after `tries` tries since a join last held: 1, 2, 4, 8, then 15 at most. */
export const rejoinWait = (tries: number): number => Math.min(15, 2 ** tries);

/** What follows a close: joining again after a wait, at once, or once the player plays again, the page reloading for
 *  a new build, or nothing more. */
export interface Outcome {
  readonly next: 'rejoin' | 'rejoinAtOnce' | 'rejoinOnPlay' | 'reload' | 'stop';
  readonly line: Line;
}

type Closed = keyof typeof CLOSES;

/** What follows each of the rooms' closes. Joining again is never tried where the room would turn the player away
 *  again: they play in another tab, the room does not exist or load, or the page broke the messages' rules. */
const OUTCOMES: Record<Closed, Outcome> = {
  left: { next: 'rejoin', line: 'rejoining' },
  notAMessage: { next: 'stop', line: 'unreadable' },
  outOfOrder: { next: 'stop', line: 'outOfOrder' },
  flood: { next: 'stop', line: 'flood' },
  tooBig: { next: 'stop', line: 'tooBig' },
  failed: { next: 'rejoin', line: 'rejoining' },
  full: { next: 'rejoin', line: 'roomFull' },
  crowded: { next: 'rejoin', line: 'crowded' },
  signInDown: { next: 'rejoin', line: 'signInDown' },
  elsewhere: { next: 'stop', line: 'elsewhere' },
  updated: { next: 'reload', line: 'updated' },
  notSignedIn: { next: 'rejoin', line: 'rejoining' },
  unknownRoom: { next: 'stop', line: 'unknownRoom' },
  notLoaded: { next: 'stop', line: 'notLoaded' },
  // Not before: a hidden tab plays nothing, and would spend a ticket and a join each time it is let go again.
  away: { next: 'rejoinOnPlay', line: 'away' },
  // The room's file is the one to play on from, so there is nothing to wait for; a room that disagrees again soon is
  // tried after the waits that grow.
  disagreed: { next: 'rejoinAtOnce', line: 'disagreed' },
};

/** What follows a close with `code` and `reason`: by the close the table names with both, else by its code alone (the
 *  closes that share a code share what follows), else a network's drop, which is joined again. */
export function outcomeOf(code: number, reason: string): Outcome {
  const named = Object.keys(CLOSES) as Closed[];
  const close =
    named.find((name) => CLOSES[name].code === code && CLOSES[name].reason === reason) ??
    named.find((name) => CLOSES[name].code === code);
  return close ? OUTCOMES[close] : OUTCOMES.failed;
}

/** What the connection tells the game, and asks of it. */
export interface Told {
  /** The room's welcome, to the hello that carried `options`. */
  welcomed(welcome: Welcome, options: MissionOptions): void;
  stepped?(stepped: Stepped): void;
  /** Who is in the shared place joined, ten times a second. */
  people?(everyone: Everyone): void;
  /** What the room of a Company's mission says. */
  squad?(said: Rallying | Grounded | Taken): void;
  /** The settings the player's run is made with now, for the hello of each join. */
  options(): MissionOptions;
  /** The line the player reads about the room now, or null once there is nothing to say. `ends` where no room plays
   *  this game any more, and none is joined again: nothing played on would be kept. */
  said(line: Line | null, ends?: boolean): void;
  /** The room speaks another protocol: the page reloads to take the new build. */
  outdated(): void;
}

export class Connection {
  private readonly dial: Dial;
  private readonly told: Told;
  private readonly clock: Clock;
  /** Which try the channel open now is: what an older one still hears is no news. */
  private generation = 0;
  private channel: Channel | null = null;
  /** The settings the hello of the join under way carried, which the room makes the player's run with. */
  private hello: MissionOptions;
  private welcomed = false;
  private stopped = false;
  /** Let go as away, or a wait to join again over while the tab played nothing: joined again once the player plays. */
  private away = false;
  private playedAt = -Infinity;
  private tries = 0;
  private welcomedAt: number | null = null;
  private unheard = 0;
  private quietAt = Infinity;
  private draining = false;
  private stopQuiet: () => void = () => undefined;
  private stopWaiting: () => void = () => undefined;
  /** A wait to join again is under way that the room did not ask for, which the network's return may cut short. */
  private waitingFree = false;
  /** A game-requested refresh can use the already scheduled ticket, but cannot override a refusal. */
  private retryAt = 0;

  constructor(dial: Dial, told: Told, clock: Clock) {
    [this.dial, this.told, this.clock, this.hello] = [dial, told, clock, told.options()];
    this.join();
  }

  /** Whether an input sent now reaches the room: only once welcomed, as an input numbered before the welcome would be
   *  out of order in the join, and not while the room has gone unheard too long. */
  get canSend(): boolean {
    return this.welcomed && this.channel !== null && this.unheard < UNHEARD_MOST;
  }

  /** Sends a message, while one may be sent (`canSend`). */
  send(bytes: Uint8Array<ArrayBuffer>): void {
    if (!this.canSend || !this.channel) return;
    this.channel.send(bytes);
    this.unheard += 1;
  }

  /** The player plays a tick: a room that let them go as away, or that waits for them to play, is joined again. */
  played(): void {
    this.playedAt = this.clock.now();
    // The first frame back can precede a throttled timer.
    if (this.playedAt >= this.quietAt) {
      this.stopQuiet();
      this.checkQuiet();
    }
    if (!this.away || this.stopped) return;
    this.away = false;
    this.told.said('rejoining');
    this.join();
  }

  /** The game cannot reach the room while joined (`canSend` is false): the room is taken for lost. */
  lose(): void {
    if (this.welcomed) this.lost('rejoining');
  }

  /** Leaves the room and joins it again at once, by the game's own choice: the player signed in to another account, or
   *  was paid for a mission. No room was lost, so nothing is said of it but a `line` the player is to know. */
  joinAgain(line?: Line): void {
    if (this.stopped || this.clock.now() < this.retryAt) return;
    this.stopWaiting();
    [this.away, this.waitingFree] = [false, false];
    this.letGo();
    if (line) this.told.said(line);
    this.join();
  }

  /** The browser says the network is back: a wait to join again ends at once, unless the room asked for it. */
  networkBack(): void {
    if (!this.waitingFree || this.stopped) return;
    this.stopWaiting();
    this.waitingFree = false;
    this.rejoin();
  }

  /** Leaves the room for good. */
  close(): void {
    this.stopped = true;
    this.letGo();
    this.stopWaiting();
  }

  private join(): void {
    const generation = ++this.generation;
    const now = () => generation === this.generation;
    const heard = {
      message: (bytes: Uint8Array) => {
        if (now()) this.message(bytes);
      },
      closed: (code: number, reason: string) => {
        if (now()) this.closed(code, reason);
      },
    };
    this.hello = this.told.options();
    this.dial(heard, this.hello).then(
      (channel) => {
        if (!now()) return channel.close();
        this.channel = channel;
        // From the socket's opening, with the ticket in hand: a sign-in that hangs has its own time, and says so.
        this.watchQuiet();
      },
      (error: unknown) => {
        if (!now()) return;
        if (!(error instanceof Unreached)) console.error('The game could not join its room:', error);
        const unreached = error instanceof Unreached ? error : new Unreached('rejoining');
        this.lost(unreached.line, unreached.waitMs);
      },
    );
  }

  private message(bytes: Uint8Array): void {
    this.unheard = 0;
    this.watchQuiet();
    const message = readFromRoom(bytes);
    if (message?.kind === 'welcome') return this.welcome(message);
    if (!this.welcomed) return;
    if (!message) return;
    if (message.kind === 'stepped') this.told.stepped?.(message);
    else if (message.kind === 'people') this.told.people?.(message);
    else this.told.squad?.(message);
  }

  private welcome(welcome: Welcome): void {
    if (welcome.protocol !== PROTOCOL) return this.end({ next: 'reload', line: 'updated' });
    [this.welcomed, this.welcomedAt] = [true, this.clock.now()];
    this.told.said(null);
    this.told.welcomed(welcome, this.hello);
  }

  private closed(code: number, reason: string): void {
    const outcome = outcomeOf(code, reason);
    if (outcome.next === 'rejoin') return this.lost(outcome.line);
    if (outcome.next === 'rejoinAtOnce') return this.lost(outcome.line, 0, true);
    if (outcome.next !== 'rejoinOnPlay') return this.end(outcome);
    this.letGo();
    this.away = true;
    this.told.said(outcome.line);
  }

  /** The channel is lost: the player is told, and the room joined again after a wait, `waitMs` at least, or `atOnce`
   *  when the waits have not begun to grow. */
  private lost(line: Line, waitMs = 0, atOnce = false): void {
    this.letGo();
    if (this.stopped) return;
    this.told.said(line);
    // Only a join that held starts the waits over; a try that failed keeps them growing.
    if (this.welcomedAt !== null && this.clock.now() - this.welcomedAt >= HELD_MS) this.tries = 0;
    this.welcomedAt = null;
    this.retryAt = this.clock.now() + waitMs;
    this.waitingFree = waitMs === 0;
    const wait = atOnce && this.tries === 0 ? 0 : Math.max(rejoinWait(this.tries) * 1000, waitMs);
    this.tries += 1;
    this.stopWaiting = this.clock.after(wait, () => {
      this.waitingFree = false;
      this.rejoin();
    });
  }

  /** The wait to join again is over. Online, a tab that played and plays nothing now (hidden) joins at its next tick
   *  instead: a join spends a ticket, and takes the room from the tab the player plays in. A tab that never played
   *  joins at once, as the game plays no tick before its first welcome. */
  private rejoin(): void {
    const played = this.playedAt > Number.NEGATIVE_INFINITY;
    if (this.dial.online && played && this.clock.now() - this.playedAt > PLAYING_MS) this.away = true;
    else this.join();
  }

  /** Nothing more is tried: the page reloads, or the player is told why. */
  private end(outcome: Outcome): void {
    this.close();
    if (outcome.next === 'reload') this.told.outdated();
    else this.told.said(outcome.line, true);
  }

  /** Move the deadline on each message. A single timer follows it, even at thirty messages a second. */
  private watchQuiet(): void {
    const arm = this.quietAt === Infinity;
    this.quietAt = this.clock.now() + QUIET_DROP_MS;
    this.draining = false;
    if (arm) this.stopQuiet = this.clock.after(QUIET_DROP_MS, this.checkQuiet);
  }

  private readonly checkQuiet = (): void => {
    const now = this.clock.now();
    if (this.quietAt === Infinity) return;
    if (now >= this.quietAt) {
      if (this.draining || now - this.quietAt < LATE_MS) return this.lost('rejoining');
      // Give queued traffic a chance once. A late grace timer cannot grant another grace.
      this.draining = true;
      this.quietAt = now + DRAIN_MS;
    }
    this.stopQuiet = this.clock.after(Math.ceil(this.quietAt - now), this.checkQuiet);
  };

  /** Lets the channel go, if one is open: it hears nothing more. */
  private letGo(): void {
    this.generation += 1;
    this.quietAt = Infinity;
    this.draining = false;
    this.stopQuiet();
    this.channel?.close();
    [this.channel, this.welcomed, this.unheard] = [null, false, 0];
  }
}
