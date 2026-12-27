// A room hosted for the tests: the real room's WebAssembly, a clock stepped by hand, files kept in memory, and pages
// that join it and play their own runs as a page does.

import { setImmediate } from 'node:timers/promises';
import { HandClock } from './clockForTests.ts';
import { pageRun } from './missionForTests.ts';
import { type PageInput, PageSocket, helloBytes, inputsBytes } from './pageForTests.ts';
import { type RoomDoor, openRoomDoor } from './roomDoor.ts';
import { KEEP_APART_MS, PLACEHOLDER_AWAY_MS, RoomHost, type Saves, type Signed, type SignIn } from './roomHost.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';

/** Each ticket signs in as the account it spells, playing the slot spelled after a `#`, else the first. */
const asSpelled: SignIn = (ticket) => {
  const [account = '', slot = '0'] = ticket.split('#');
  return Promise.resolve({ account, slot: Number(slot) });
};

/** What a commander's file is kept under here: their account, and past the first slot, its number after a `#`. */
const keyOf = ({ account, slot }: Signed): string => (slot === 0 ? account : `${account}#${slot}`);

/** Whether two files are one commander's, by the callsign and the seed neither ever changes. */
function oneCommander(kept: string, file: string): boolean {
  const [a, b] = [kept, file].map((body) => JSON.parse(body) as { alias?: unknown; intro?: { seed?: unknown } });
  return a?.alias === b?.alias && a?.intro?.seed === b?.intro?.seed;
}

/** Files kept by commander, in memory, as the accounts keep them. */
export class SavesForTests implements Saves {
  readonly files = new Map<string, string>();

  load(commander: Signed): Promise<string | null> {
    return Promise.resolve(this.files.get(keyOf(commander)) ?? null);
  }

  keep(commander: Signed, file: string, first: boolean): Promise<boolean> {
    const kept = this.files.get(keyOf(commander));
    const taken = kept === undefined ? first : oneCommander(kept, file);
    if (taken) this.files.set(keyOf(commander), file);
    return Promise.resolve(taken);
  }
}

/** A room whose players' runs save the files the test says, each once. */
export function savingDoor() {
  let file: string | null = null;
  const kept = () => {
    const saved = file;
    file = null;
    return saved;
  };
  return { door: { ...openRoomDoor(ROOM_WASM), kept }, saving: (next: string) => void (file = next) };
}

/** A host over a room of its own, as online, the times it asked to start over, its clock, and the files it kept. */
export function hosted(
  signIn: SignIn = asSpelled,
  door: RoomDoor = openRoomDoor(ROOM_WASM),
  saves = new SavesForTests(),
) {
  const clock = new HandClock();
  const restarts = { count: 0 };
  const failed = () => (restarts.count += 1);
  const host = new RoomHost(door, {
    clock,
    signIn,
    saves,
    failed,
    awayMs: PLACEHOLDER_AWAY_MS,
    keepApartMs: KEEP_APART_MS,
  });
  return { host, clock, restarts, saves };
}

/** Lets what the host awaits (a sign-in, a file) answer. */
export const settled = (): Promise<void> => setImmediate();

let tickets = 0;

/** How long a join may wait for its sign-in: the accounts' redeem hashes off the event loop, so a busy machine takes
 *  more turns of it, not more time. */
const SIGN_IN_WAIT_MS = 2000;

/** A page that opened a socket from `address` and said hello with `ticket` (a new account's by default), once the
 *  host has welcomed it or closed it, or has said nothing for `SIGN_IN_WAIT_MS`. */
export async function joined(host: RoomHost, address = '203.0.113.9', ticket = `account-${++tickets}`) {
  const page = new PageSocket();
  host.open(page, address);
  host.message(page, helloBytes(ticket));
  const until = performance.now() + SIGN_IN_WAIT_MS;
  while (page.received.length === 0 && page.closed === null && performance.now() < until) await settled();
  return page;
}

/** A welcomed page's play: its run, made as the welcome says the room made the player's (with no settings, as
 *  `joined` says hello), and each input it sends after stepping that run with it, the newest eight each time. */
export function played(host: RoomHost, page: PageSocket) {
  const { saved, seed } = page.welcome();
  const run = pageRun(saved, {}, seed);
  const sent: PageInput[] = [];
  return {
    sent,
    /** Plays a tick moving `x` sideways, doing the acts of `acts` (their JSON), and sends it. */
    send: (x = 1, acts?: string): void => {
      const fingerprint = run.tick({ x, ...(acts === undefined ? {} : { acts: JSON.parse(acts) as unknown }) });
      sent.push({ sequence: sent.length + 1, fingerprint, x, ...(acts === undefined ? {} : { acts }) });
      host.message(page, inputsBytes(sent.slice(-8)));
    },
  };
}

/** A timer's step a little past one tick, so each fire runs one. */
export const STEP_MS = 17;

/** Plays a welcomed page from the title through the crossing to the account form, a tick each timer's step, and takes
 *  the alias, which saves the file: the alias is refused until the form is up. */
export function playedToTheAccount(host: RoomHost, clock: HandClock, page: PageSocket) {
  const inputs = played(host, page);
  inputs.send(0, '["begin"]');
  clock.advance(STEP_MS);
  for (let tick = 0; tick < 200; tick++) {
    inputs.send(0, '[{"account":"Kestrel"}]');
    clock.advance(STEP_MS);
  }
  return inputs;
}

/** What a page's channel hears from the room, as the game's channels hand it on. */
export interface Hearing {
  message(bytes: Uint8Array): void;
  closed(code: number, reason: string): void;
}

/** A page's channel into `host`, as the game opens one: it says `hello` at once, and hears what the room sends and how
 *  it closes the socket. Closing it is the page leaving. */
export function channelInto(host: RoomHost, heard: Hearing, hello: Uint8Array, address = '203.0.113.9') {
  const socket = { send: (bytes: Uint8Array) => heard.message(bytes.slice()), close: heard.closed.bind(heard) };
  host.open(socket, address);
  host.message(socket, hello);
  return { send: (bytes: Uint8Array) => host.message(socket, bytes.slice()), close: () => host.closed(socket) };
}
