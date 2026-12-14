// The room's WebAssembly (`crates/room-wasm`), called as a host calls it: a message is lent into the module's memory
// and given back whatever happens, and an answer is copied out and given back. Memory is read through a fresh view
// each time, as the module's memory may grow and move between two calls.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { exportsUnlike, takeOut } from '../doors.ts';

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
  room_join(flies: number): number;
  room_leave(player: number): number;
  room_let_go(ticks: number): void;
  room_input(player: number, address: number, length: number): number;
  room_received(player: number): number;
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
  room_let_go: 'function',
  room_input: 'function',
  room_received: 'function',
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
  /** A new player's number, or 0 when the room is full: on foot, or in a ship when `flies`. */
  join(flies: boolean): number;
  /** Takes a player out: whether they were in. */
  leave(player: number): boolean;
  input(player: number, message: Uint8Array): Answer;
  /** The number of a player's last input received, which moves only as an input the room had not had comes; 0 for a
   *  player not in the room. */
  received(player: number): number;
  /** One tick: whether snapshots are due after it. */
  tick(): boolean;
  /** Lets `ticks` of the room's clock go by unstepped, when the host could not run them. */
  letGo(ticks: number): void;
  /** The snapshot built for a player after the last tick; empty for a player not in the room. */
  snapshotFor(player: number): Uint8Array;
  /** A player's welcome; empty for a player not in the room. */
  welcome(player: number): Uint8Array;
}

/** Opens a room in a new instance of the compiled `room-wasm` module. Throws if the module is not the one the door was
 *  written for: other exports, or another protocol than this build's. */
export function openRoomDoor(module: WebAssembly.Module): RoomDoor {
  const problems = exportsUnlike(module, KINDS);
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
  // The protocol, the most bytes a message may have, and the ticks a second, as little-endian 32-bit numbers.
  const layout = new DataView(takeOut(exports, exports.room_layout()).buffer);
  const protocol = layout.getUint32(0, true);
  if (protocol !== PROTOCOL) throw new Error(`room.wasm speaks protocol ${protocol}, this build ${PROTOCOL}`);
  exports.room_open();
  return {
    messageMost: layout.getUint32(4, true),
    tickHz: layout.getUint32(8, true),
    join: (flies) => exports.room_join(flies ? 1 : 0),
    leave: (player) => exports.room_leave(player) === 1,
    input: (player, message) =>
      answerOf(lend(message, (address) => exports.room_input(player, address, message.length))),
    // WebAssembly hands a 32-bit number to JavaScript signed.
    received: (player) => exports.room_received(player) >>> 0,
    tick: () => exports.room_tick() === 1,
    letGo: (ticks) => exports.room_let_go(ticks),
    snapshotFor: (player) => takeOut(exports, exports.room_snapshot_for(player)),
    welcome: (player) => takeOut(exports, exports.room_welcome(player)),
  };
}
