// One room, hosted: the same for the rooms online and the room a player plays alone, so both speak the same bytes.
// Each socket says hello first; its ticket is redeemed for an account, the file that account saved last is loaded,
// and only then does the room hear of the player, whose run it makes from that file. While anyone plays, the room
// ticks at its rules' rate, each player is told how their run stands, one whose run their page disagreed with is let
// go to join again, and each file a run saves is kept for its account, never holding the ticks up. The host trusts
// nothing a socket sends: every message is held to a size and a rate before the room reads it.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import type { Clock } from './clock.ts';
import { CLOSES, type Close } from './closes.ts';
import { readHello } from './hello.ts';
import { ANSWER, type RoomDoor } from './roomDoor.ts';
import { TokenBucket } from './tokenBucket.ts';

/** A player's connection, as the host uses it: a WebSocket online, a MessagePort alone. */
export interface Socket {
  send(bytes: Uint8Array): void;
  close(code: number, reason: string): void;
}

/** Whose a hello's ticket is: the account, its username (null for a guest, absent alone), and which of its commander
 *  slots it plays. */
export interface Signed {
  readonly glyphs?: readonly number[];
  readonly account: string;
  readonly name?: string | null;
  readonly slot: number;
}

/** Whom a hello's ticket signs in, or null for a ticket that signs in no one. It may throw when whoever answers cannot
 *  be reached. */
export type SignIn = (ticket: string) => Promise<Signed | null>;

/** Where each commander's file is kept, by its account and slot: the accounts online, the game's own store
 *  alone. Either may throw when whoever keeps them cannot be reached. */
export interface Saves {
  /** The file the commander saved last, its JSON, or null for none. */
  load(commander: Signed): Promise<string | null>;
  /** Keeps a file the commander's run saved, its JSON: false where whoever keeps them refuses it for good. Only the
   *  `first` of a commander who had none may make one: any other whose file is gone is one the player deleted. */
  keep(commander: Signed, file: string, first: boolean): Promise<boolean>;
}

/** What the host is given: its clock, how a ticket signs in, where files are kept, what to do once its room has
 *  failed, how long a player may be away, and how far apart its files are kept. */
export interface Hosting {
  readonly clock: Clock;
  readonly signIn: SignIn;
  readonly saves: Saves;
  /** The room's WebAssembly failed and every socket is closed: start over with a new host. */
  readonly failed: () => void;
  /** How far a player may fall behind in new inputs, one every two ticks, before they are let go as away,
   *  milliseconds. None where no place is shared, as alone: the player is never let go. */
  readonly awayMs?: number;
  /** The player of `account` came to play here, or, with null, one who played left. */
  readonly changed?: (account: string | null) => void;
  /** How long it waits between two keeps of one account, milliseconds. None alone, where a keep costs no request and
   *  a closing page gives no time to wait. */
  readonly keepApartMs?: number;
}

/** How long a socket has to say hello, be signed in and have its file loaded. */
export const HELLO_WAIT_MS = 5000;
/** The most players from one network in a room at once, so no one network fills a room's places. A placeholder until
 *  the owner says how many players who share one connection may play in one room. */
export const PLACEHOLDER_PLACES_PER_NETWORK = 4;
/** The most sockets one network holds in a room that do not play yet, waiting to say hello or being signed in. A page
 *  joins on one socket at a time, so twice the places lets every player on a network join at once, even beside the
 *  sockets a dropped link left, which go within `HELLO_WAIT_MS`; and one network asks the accounts few sign-ins at
 *  once. */
export const JOINING_PER_NETWORK = 2 * PLACEHOLDER_PLACES_PER_NETWORK;
/** The most sockets a room holds at once, however many networks open them: every answer goes to every socket that
 *  plays, and the per-network limits alone let many networks open sockets without end. */
export const SOCKETS_MOST = 64;
/** How far a player in a room online may fall behind in new inputs, one every two ticks, before they are let go,
 *  milliseconds: a page sends a new input every tick while it plays, so only one that stopped (a hidden tab, a closed
 *  lid) or a socket kept open without playing falls this far behind, and none keeps a place others could play in. A
 *  placeholder until the owner sets how long a player may be away. */
export const PLACEHOLDER_AWAY_MS = 30_000;
/** The most ticks one timer's fire runs to catch up, a tenth of a second at 60 a second: a late fire catches up
 *  whole, while a long stall is not run in one burst that would make the next fire late too. Past it, the time is let
 *  go: the room's clock moves on over it unstepped, so the inputs pages made meanwhile are caught up, not left waiting
 *  behind the clock for good. */
export const CATCH_UP_MOST = 6;

/** The longest wait before a file that could not be kept is tried again, milliseconds, after waits of 1 and 2 seconds:
 *  within `HELLO_WAIT_MS`, so a player who joins again as the accounts come back waits for their file, not for
 *  another join. */
export const KEEP_AGAIN_MOST_MS = 4000;
/** How many times a file is tried, some two minutes of them, before it is let go: a join waits for its account's
 *  files, so none may hold one up for good. */
const KEEP_TRIES = 30;

/** How long an online room waits after keeping an account's file before it keeps the next, milliseconds: a page can
 *  have its run save on every tick, and each keep is a request to the accounts and a write. Only the newest is kept
 *  then, at once when its player leaves or joins again. */
export const KEEP_APART_MS = 3000;

/** An account's files not kept yet, the newest of each commander by its slot and each that counts by itself, whose each
 *  is, and when none is left. */
interface Keeping {
  readonly files: Map<unknown, Waiting>;
  done: Promise<void>;
  /** How many more keeps the next follows at once, and what ends the wait after one that it does not. */
  hurried: number;
  endWait: () => void;
}

interface Waiting {
  readonly slot: number;
  readonly file: string;
  readonly held: Pick<Held, 'first'>;
  /** Told whether it was kept, or that it is let go. */
  readonly over: (kept: boolean) => void;
}

/** A socket the host holds: waiting to say hello, signing in, or playing as a player. */
interface Held {
  readonly network: string;
  readonly bucket: TokenBucket;
  state: 'waiting' | 'signing' | 'playing';
  /** When the player is let go as away, unless new inputs buy them more time. */
  until: number;
  /** The number of their last input the room had received when last asked. */
  received: number;
  player: number;
  commander: Signed;
  /** Whether their commander has no file kept yet. */
  first: boolean;
  stopWaiting: () => void;
}

export class RoomHost {
  private readonly door: RoomDoor;
  private readonly hosting: Hosting;
  private readonly sockets = new Map<Socket, Held>();
  /** How many sockets each network holds that do not play yet, kept as they come, play and go, so an open scans
   *  nothing. */
  private readonly joiningFrom = new Map<string, number>();
  /** Each account's files being kept: a join loads only once they are. */
  private readonly keeping = new Map<string, Keeping>();
  private stopTicking: (() => void) | null = null;
  private broken = false;

  constructor(door: RoomDoor, hosting: Hosting) {
    this.door = door;
    this.hosting = hosting;
  }

  /** Whether a copy of a place that holds `places` takes a join from `network`, or the next should. Judged on every
   *  socket held, those still signing in too, so two who join at once do not both take the last place. */
  takes(network: string, places: number): boolean {
    const near = [...this.sockets.values()].filter((held) => held.network === network).length;
    return this.sockets.size < places && near < PLACEHOLDER_PLACES_PER_NETWORK;
  }

  /** Who plays here now: each account, the network it plays from, and the slot of its commander. */
  playing(): { readonly account: string; readonly network: string; readonly slot: number }[] {
    return [...this.sockets.values()].flatMap(({ state, commander: { account, slot }, network }) =>
      state === 'playing' ? [{ account, network, slot }] : [],
    );
  }

  /** Lets the players of `accounts` go. */
  letGo(accounts: readonly string[], why: Close): void {
    for (const [socket, { state, commander }] of this.sockets)
      if (state === 'playing' && accounts.includes(commander.account)) this.dismiss(socket, why);
  }

  /** A socket opened from `network` (as its limits key it): it has `HELLO_WAIT_MS` to say hello and be signed in. */
  open(socket: Socket, network: string): void {
    if (this.broken) return close(socket, CLOSES.failed);
    if (this.sockets.size >= SOCKETS_MOST) return close(socket, CLOSES.full);
    const joining = this.joiningFrom.get(network) ?? 0;
    if (joining >= JOINING_PER_NETWORK) return close(socket, CLOSES.crowded);
    this.joiningFrom.set(network, joining + 1);
    const { clock } = this.hosting;
    const held: Held = {
      network,
      bucket: new TokenBucket(clock.now()),
      first: true,
      state: 'waiting',
      until: 0,
      received: 0,
      player: 0,
      commander: { account: '', slot: 0 },
      stopWaiting: () => undefined,
    };
    // Once the hello is read, the wait runs out only on the accounts, which have not answered.
    const waitedOut = () => (held.state === 'signing' ? CLOSES.signInDown : CLOSES.notSignedIn);
    held.stopWaiting = clock.after(HELLO_WAIT_MS, () => this.dismiss(socket, waitedOut()));
    this.sockets.set(socket, held);
  }

  /** A message on a socket: bytes as an `ArrayBuffer` or a `Uint8Array`; anything else is not a message. */
  message(socket: Socket, data: unknown): void {
    const held = this.sockets.get(socket);
    // A socket let go of costs nothing more, whatever it still sends.
    if (!held) return;
    const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data instanceof Uint8Array ? data : null;
    if (bytes === null) return this.dismiss(socket, CLOSES.notAMessage);
    if (bytes.length > this.door.messageMost) return this.dismiss(socket, CLOSES.tooBig);
    if (!held.bucket.take(this.hosting.clock.now())) return this.dismiss(socket, CLOSES.flood);
    switch (held.state) {
      case 'waiting':
        return void this.hello(socket, held, bytes);
      case 'signing':
        return this.dismiss(socket, CLOSES.outOfOrder);
      case 'playing':
        return this.input(socket, held.player, bytes);
    }
  }

  /** A socket closed, or failed, by itself: its player leaves. */
  closed(socket: Socket): void {
    this.leave(socket);
  }

  /** Reads a hello, signs its ticket in, loads their commander's file, and joins the player if their network has a
   *  place for them: one account plays once in a room, so its older socket goes. */
  private async hello(socket: Socket, held: Held, bytes: Uint8Array): Promise<void> {
    const hello = readHello(bytes);
    if (hello === null) return this.dismiss(socket, CLOSES.notAMessage);
    if (hello.protocol !== PROTOCOL) return this.dismiss(socket, CLOSES.updated);
    held.state = 'signing';
    const signed = await this.hosting.signIn(hello.ticket).catch((error: unknown) => {
      console.error('The room could not reach sign-in:', error);
      return undefined;
    });
    if (this.sockets.get(socket) !== held) return;
    if (signed === undefined) return this.dismiss(socket, CLOSES.signInDown);
    if (signed === null) return this.dismiss(socket, CLOSES.notSignedIn);
    // The file is loaded once the account's files still being kept are, and again once an older socket of theirs goes,
    // as that one played on and saved while the file loaded: a player who joins again plays on from the newest.
    let saved: string | null | undefined;
    for (;;) {
      this.hurry(signed.account);
      saved = await (this.keeping.get(signed.account)?.done ?? Promise.resolve())
        .then(() => this.hosting.saves.load(signed))
        .catch((error: unknown) => {
          console.error("The room could not load the player's file:", error);
          return undefined;
        });
      if (this.sockets.get(socket) !== held) return;
      if (saved === undefined) return this.dismiss(socket, CLOSES.signInDown);
      // Judged once the account is known, on the network's players then: one taking back their own place, from
      // another tab or over a link that dropped unseen, holds no more places than before, and their older socket goes
      // only once the newer may play.
      let older: Socket | null = null;
      let playing = 0;
      for (const [other, before] of this.sockets) {
        if (before.state !== 'playing') continue;
        if (before.commander.account === signed.account) older = other;
        else if (before.network === held.network) playing += 1;
      }
      if (playing >= PLACEHOLDER_PLACES_PER_NETWORK) return this.dismiss(socket, CLOSES.crowded);
      if (!older) break;
      this.dismiss(older, CLOSES.elsewhere);
    }
    const player = this.call(() =>
      this.door.join(hello.options, saved, signed.name ?? null, signed.account, signed.glyphs),
    );
    if (player === undefined) return;
    if (player === 0) return this.dismiss(socket, CLOSES.full);
    held.stopWaiting();
    this.doneJoining(held.network);
    held.state = 'playing';
    // A player who just joined has a whole away time before their inputs are judged.
    held.until = this.hosting.clock.now() + (this.hosting.awayMs ?? Infinity);
    held.player = player;
    held.commander = signed;
    held.first = saved === null;
    const welcome = this.call(() => this.door.welcome(player));
    if (welcome === undefined) return;
    send(socket, welcome);
    this.startTicking();
    this.hosting.changed?.(signed.account);
  }

  /** Hands a player's message to the room; any answer but taken means the page is not keeping to the messages. */
  private input(socket: Socket, player: number, bytes: Uint8Array): void {
    const answer = this.call(() => this.door.input(player, bytes));
    switch (answer) {
      case undefined:
      case ANSWER.taken:
        return;
      case ANSWER.notAMessage:
        return this.dismiss(socket, CLOSES.notAMessage);
      case ANSWER.outOfOrder:
        return this.dismiss(socket, CLOSES.outOfOrder);
      case ANSWER.tooBig:
        return this.dismiss(socket, CLOSES.tooBig);
      case ANSWER.refused:
        return this.dismiss(socket, CLOSES.updated);
      // The host and its room disagree on who plays, which a room working as it should never does.
      case ANSWER.noSuchPlayer:
        return this.dismiss(socket, CLOSES.failed);
    }
  }

  /** Ticks the room as its clock says, at most `CATCH_UP_MOST` ticks a fire, and answers when answers are due. */
  private startTicking(): void {
    if (this.stopTicking) return;
    const { clock } = this.hosting;
    const tickMs = 1000 / this.door.tickHz;
    let started = clock.now();
    let ticked = 0;
    this.stopTicking = clock.every(tickMs, () => {
      const late = Math.floor((clock.now() - started) / tickMs) - ticked;
      const ticks = Math.min(late, CATCH_UP_MOST);
      started += (late - ticks) * tickMs;
      if (late > ticks) this.call(() => this.door.letGo(late - ticks));
      if (this.broken) return;
      let due = false;
      for (let tick = 0; tick < ticks; tick++) {
        const after = this.call(() => this.door.tick());
        if (after === undefined) return;
        due ||= after;
      }
      ticked += ticks;
      // Once after the fire's ticks, not after each: an answer older than the room is never worth sending.
      if (due) this.answer();
    });
  }

  /** Tells each player how their run stands, after keeping what it saved; lets go one away, or whose page disagreed. */
  private answer(): void {
    const now = this.hosting.clock.now();
    for (const [socket, held] of this.sockets) {
      if (held.state !== 'playing') continue;
      // Checked as answers go, thirty times a second, rather than by a timer reset at each of sixty inputs.
      if (this.away(held, now)) {
        this.dismiss(socket, CLOSES.away);
        continue;
      }
      if (this.call(() => this.door.disagreed(held.player))) {
        this.dismiss(socket, CLOSES.disagreed);
        continue;
      }
      this.keepSaved(held);
      const stepped = this.call(() => this.door.steppedFor(held.player));
      if (stepped === undefined) return;
      if (stepped.length > 0) send(socket, stepped);
    }
  }

  /** Keeps the file a player's run saved last, if it saved one since, in place of one of that commander's still
   *  waiting to be kept. */
  private keepSaved(held: Held): void {
    const file = this.call(() => this.door.kept(held.player));
    const { account, slot } = held.commander;
    if (file) this.keepSoon(account, slot, { slot, file, held, over: () => undefined });
  }

  /** Keeps `file` for a commander, here or not, beside whatever else of theirs waits to be: whether it was, in the
   *  end. */
  keep({ account, slot }: Signed, file: string): Promise<boolean> {
    return new Promise((over) => this.keepSoon(account, over, { slot, file, held: { first: false }, over }));
  }

  /** Has `waiting` kept, in place of what waits under the same `key`. */
  private keepSoon(account: string, key: unknown, waiting: Waiting): void {
    const before = this.keeping.get(account);
    if (before) return void before.files.set(key, waiting);
    // Handed over now, before anything is awaited: a player let go has their socket closed straight after, and a room
    // alone keeps over that socket's port.
    const keeping: Keeping = {
      files: new Map([[key, waiting]]),
      done: Promise.resolve(),
      hurried: 0,
      endWait: () => undefined,
    };
    this.keeping.set(account, keeping);
    keeping.done = this.keepAll(account, keeping);
  }

  /** Keeps `account`'s files, and those that come meanwhile, one at a time and `keepApartMs` apart: each is tried until
   *  it is kept, as an outage passes and the run may save nothing more for a long while. */
  private async keepAll(account: string, keeping: Keeping): Promise<void> {
    const { files } = keeping;
    let tries = 0;
    for (let next = files.entries().next().value; next; next = files.entries().next().value) {
      const [key, saved] = next;
      const { slot, file, held } = saved;
      let kept = false;
      try {
        if ((kept = await this.hosting.saves.keep({ account, slot }, file, held.first))) held.first = false;
        else console.error("The player's file was refused, and is not kept.");
      } catch (error) {
        if (tries++ === 0) console.error("The room could not keep the player's file, and tries again:", error);
        if (tries < KEEP_TRIES) {
          const wait = Math.min(KEEP_AGAIN_MOST_MS, 1000 * 2 ** (tries - 1));
          await new Promise<void>((over) => this.hosting.clock.after(wait, over));
          continue;
        }
        console.error("The player's file could not be kept, and is let go.");
      }
      tries = 0;
      if (files.get(key) === saved) files.delete(key);
      saved.over(kept);
      await this.apart(keeping);
    }
    this.keeping.delete(account);
  }

  /** Waits out the time between two keeps, unless the account's player has left or joined again since. */
  private apart(keeping: Keeping): Promise<void> | undefined {
    const { clock, keepApartMs } = this.hosting;
    if (keepApartMs === undefined) return undefined;
    if (keeping.hurried > 0) return void (keeping.hurried -= 1);
    return new Promise((over) => {
      const stop = clock.after(keepApartMs, over);
      keeping.endWait = () => {
        stop();
        over();
      };
    });
  }

  /** Has the files of `account` that wait to be kept follow the one under way at once, as its player leaves or joins
   *  again. Those its run saves later wait as ever, as a page can have it save on every tick. */
  private hurry(account: string): void {
    const keeping = this.keeping.get(account);
    if (!keeping) return;
    keeping.hurried = keeping.files.size + 1;
    keeping.endWait();
  }

  /** Whether a player is away. Each new input the room received from them buys them two ticks, up to the away time
   *  ahead, and one whose time runs out is away. A page sends a new input each tick it plays, at any frame rate, and
   *  fewer only in a stall or while the room is unheard, and its link may bunch them: half leaves room for that, while
   *  a page that stopped is let go the away time after its last input, and a socket kept open with a new input now and
   *  then, to hold a place, within one. */
  private away(held: Held, now: number): boolean {
    const { awayMs } = this.hosting;
    if (awayMs === undefined) return false;
    const received = this.call(() => this.door.received(held.player));
    if (received === undefined) return false;
    const fresh = (received - held.received) >>> 0;
    held.received = received;
    held.until = Math.min(now + awayMs, held.until + (fresh * 2000) / this.door.tickHz);
    return now >= held.until;
  }

  /** Lets a socket go and closes it, so nothing more is sent to it while it closes. */
  private dismiss(socket: Socket, why: Close): void {
    this.leave(socket);
    close(socket, why);
  }

  /** A socket is let go: its player leaves the room, if it had one, and gives their network's place back; else it
   *  no longer counts among its network's sockets that do not play yet. With no one left playing the room stops
   *  ticking. */
  private leave(socket: Socket): void {
    const held = this.sockets.get(socket);
    if (!held) return;
    this.sockets.delete(socket);
    held.stopWaiting();
    if (held.state === 'playing') {
      this.keepSaved(held);
      this.hurry(held.commander.account);
      this.call(() => this.door.leave(held.player));
      this.hosting.changed?.(null);
    } else this.doneJoining(held.network);
    if (![...this.sockets.values()].some((other) => other.state === 'playing')) {
      this.stopTicking?.();
      this.stopTicking = null;
    }
  }

  /** A socket from `network` no longer counts among those that do not play yet: it plays, or is let go. */
  private doneJoining(network: string): void {
    const left = (this.joiningFrom.get(network) ?? 0) - 1;
    if (left > 0) this.joiningFrom.set(network, left);
    else this.joiningFrom.delete(network);
  }

  /** A call into the room. One that throws (a WebAssembly trap) leaves the room's memory past trusting: every socket
   *  is closed, and whoever hosts it starts over. Once it has, nothing calls into it again. */
  private call<T>(into: () => T): T | undefined {
    if (this.broken) return undefined;
    try {
      return into();
    } catch (error) {
      this.fail(error);
      return undefined;
    }
  }

  private fail(error: unknown): void {
    if (this.broken) return;
    console.error('The room failed:', error);
    this.broken = true;
    this.stopTicking?.();
    this.stopTicking = null;
    for (const [socket, held] of this.sockets) {
      held.stopWaiting();
      close(socket, CLOSES.failed);
    }
    this.sockets.clear();
    this.hosting.failed();
  }
}

/** Sends, unless the socket is closing: its own close then lets its player go. */
function send(socket: Socket, bytes: Uint8Array): void {
  try {
    socket.send(bytes);
  } catch {
    // Closing as it was sent to: nothing more is owed to it.
  }
}

function close(socket: Socket, why: Close): void {
  try {
    socket.close(why.code, why.reason);
  } catch {
    // Already closed.
  }
}
