// The room's WebAssembly (`crates/room-wasm`), called as a host calls it: a message is lent into the module's memory
// and given back whatever happens, and an answer is copied out and given back. Memory is read through a fresh view
// each time, as the module's memory may grow and move between two calls.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';

/** What `room_input` answers, by the number the module gives it. */
export const ANSWER = { taken: 0, notAMessage: 1, outOfOrder: 2, noSuchPlayer: 3, tooBig: 4, refused: 5 } as const;
export type Answer = (typeof ANSWER)[keyof typeof ANSWER];

const ANSWERS: ReadonlySet<number> = new Set(Object.values(ANSWER));

/** An answer from the module, which gives no number but these. */
function answerOf(number: number): Answer {
  if (!ANSWERS.has(number)) throw new Error(`room.wasm answered ${number}, which no answer is`);
  return number as Answer;
}

/** The module's exports, as the door calls them. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  room_open(): void;
  room_join(): number;
  room_leave(player: number): number;
  room_hold(player: number, held: number): number;
  room_input(player: number, address: number, length: number): number;
  room_tick(): number;
  room_snapshot_for(player: number): bigint;
  room_welcome(player: number): bigint;
  room_layout(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  room_open: 'function',
  room_join: 'function',
  room_leave: 'function',
  room_hold: 'function',
  room_input: 'function',
  room_tick: 'function',
  room_snapshot_for: 'function',
  room_welcome: 'function',
  room_layout: 'function',
};

/** One open room, in an instance of its own. */
export interface RoomDoor {
  /** The most bytes a message may have: the host refuses a longer one unread. */
  readonly messageMost: number;
  /** How many times a second the room is ticked. */
  readonly tickHz: number;
  /** A new player's number, or 0 when the room is full. */
  join(): number;
  /** Takes a player out: whether they were in. */
  leave(player: number): boolean;
  input(player: number, message: Uint8Array): Answer;
  /** One tick: whether snapshots are due after it. */
  tick(): boolean;
  /** The snapshot built for a player after the last tick; empty for a player not in the room. */
  snapshotFor(player: number): Uint8Array;
  /** A player's welcome; empty for a player not in the room. */
  welcome(player: number): Uint8Array;
}

/** The exports a module has that the door does not name, and those it names that the module lacks, as words. */
function unlike(module: WebAssembly.Module): string[] {
  const found = new Map(WebAssembly.Module.exports(module).map(({ name, kind }) => [name, kind as string]));
  const named = new Map<string, string>(Object.entries(KINDS));
  const extra = [...found].filter(([name, kind]) => named.get(name) !== kind).map(([name, kind]) => `${kind} ${name}`);
  const missing = [...named]
    .filter(([name, kind]) => found.get(name) !== kind)
    .map(([name, kind]) => `${kind} ${name}`);
  return [...extra.map((each) => `exports ${each}`), ...missing.map((each) => `lacks ${each}`)];
}

/** Opens a room in a new instance of the compiled `room-wasm` module. Throws if the module is not the one the door was
 *  written for: other exports, or another protocol than this build's. */
export function openRoomDoor(module: WebAssembly.Module): RoomDoor {
  const problems = unlike(module);
  if (problems.length > 0) throw new Error(`room.wasm is not the room's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  /** Copies a message into the module, runs `use` on where it is, and gives the memory back. */
  const lend = <T>(bytes: Uint8Array, use: (address: number) => T): T => {
    const address = exports.reserve(bytes.length);
    try {
      new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
      return use(address);
    } finally {
      exports.release(address, bytes.length);
    }
  };
  /** Copies out what the module handed over (its address in the high 32 bits, its length in the low) and gives the
   *  memory back. */
  const take = (packed: bigint): Uint8Array => {
    const [address, length] = [Number(packed >> 32n), Number(packed & 0xffff_ffffn)];
    try {
      return new Uint8Array(exports.memory.buffer, address, length).slice();
    } finally {
      exports.release(address, length);
    }
  };
  // The protocol, the most bytes a message may have, and the ticks a second, as little-endian 32-bit numbers.
  const layout = new DataView(take(exports.room_layout()).buffer);
  const protocol = layout.getUint32(0, true);
  if (protocol !== PROTOCOL) throw new Error(`room.wasm speaks protocol ${protocol}, this build ${PROTOCOL}`);
  exports.room_open();
  return {
    messageMost: layout.getUint32(4, true),
    tickHz: layout.getUint32(8, true),
    join: () => exports.room_join(),
    leave: (player) => exports.room_leave(player) === 1,
    input: (player, message) =>
      answerOf(lend(message, (address) => exports.room_input(player, address, message.length))),
    tick: () => exports.room_tick() === 1,
    snapshotFor: (player) => take(exports.room_snapshot_for(player)),
    welcome: (player) => take(exports.room_welcome(player)),
  };
}
