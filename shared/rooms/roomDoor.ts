// A room, called as its host calls it, and the one that runs each player's own campaign in WebAssembly.

import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { takeOut } from '../doors.ts';
import { roomWasm } from './roomWasm.ts';

/** What `room_input` answers, by the number the module gives it. */
export const ANSWER = { taken: 0, notAMessage: 1, outOfOrder: 2, noSuchPlayer: 3, tooBig: 4, refused: 5 } as const;
export type Answer = (typeof ANSWER)[keyof typeof ANSWER];

const ANSWERS: ReadonlySet<number> = new Set(Object.values(ANSWER));

/** An answer from the module, which gives no number but these. */
export function answerOf(number: number): Answer {
  if (!ANSWERS.has(number)) throw new Error(`room.wasm answered ${number}, which no answer is`);
  return number as Answer;
}

/** One open room, in an instance of its own. */
export interface RoomDoor {
  /** The most bytes a message may have: the host refuses a longer one unread. */
  readonly messageMost: number;
  /** How many times a second the room is ticked. */
  readonly tickHz: number;
  /** A new player's number, or 0 when the room is full: their run made with the settings of `options` (a hello's
   *  flags) from `saved`, the JSON of the file their account saved last, or null for none. `name` is that account's
   *  username, null for none, and `account` the account, which a place that is shared has a use for. */
  join(options: number, saved: string | null, name?: string | null, account?: string): number;
  /** Takes a player out: whether they were in. */
  leave(player: number): boolean;
  input(player: number, message: Uint8Array): Answer;
  /** The number of a player's last input received, which moves only as an input the room had not had comes; 0 for a
   *  player not in the room. */
  received(player: number): number;
  /** One tick: whether answers are due after it. */
  tick(): boolean;
  /** Lets `ticks` of the room's clock go by unstepped, when the host could not run them. */
  letGo(ticks: number): void;
  /** How a player's run stands after the last tick, as their answer; empty for a player not in the room. */
  steppedFor(player: number): Uint8Array;
  /** Whether a player's run came out otherwise than their page said its own did. */
  disagreed(player: number): boolean;
  /** The newest file a player's run saved since this was last asked, its JSON, or null for none. */
  kept(player: number): string | null;
  /** Whether the room has something a player who left is to come back to, which its host keeps for a while. */
  readonly waits?: () => boolean;
  /** A player's welcome; empty for a player not in the room. */
  welcome(player: number): Uint8Array;
}

/** A seed drawn as a room opens, which its runs' seeds are drawn from. */
const drawnSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;

/** Opens a room in a new instance of the compiled `room-wasm` module, its runs' seeds drawn from `seed`. Throws if the
 *  module is not the one the door was written for: other exports, or another protocol than this build's. */
export function openRoomDoor(module: WebAssembly.Module, seed = drawnSeed()): RoomDoor {
  const { exports, lend } = roomWasm(module);
  // The protocol, the most bytes a message may have, and the ticks a second, as little-endian 32-bit numbers.
  const layout = new DataView(takeOut(exports, exports.room_layout()).buffer);
  const protocol = layout.getUint32(0, true);
  if (protocol !== PROTOCOL) throw new Error(`room.wasm speaks protocol ${protocol}, this build ${PROTOCOL}`);
  exports.room_open(seed);
  return {
    messageMost: layout.getUint32(4, true),
    tickHz: layout.getUint32(8, true),
    join: (options, saved) => {
      const file = new TextEncoder().encode(saved ?? '');
      return lend(file, (address) => exports.room_join(options, address, file.length));
    },
    leave: (player) => exports.room_leave(player) === 1,
    input: (player, message) =>
      answerOf(lend(message, (address) => exports.room_input(player, address, message.length))),
    // WebAssembly hands a 32-bit number to JavaScript signed.
    received: (player) => exports.room_received(player) >>> 0,
    tick: () => exports.room_tick() === 1,
    letGo: (ticks) => exports.room_let_go(ticks),
    steppedFor: (player) => takeOut(exports, exports.room_stepped_for(player)),
    disagreed: (player) => exports.room_disagreed(player) === 1,
    kept: (player) => {
      const kept = exports.room_kept(player);
      return kept === 0n ? null : new TextDecoder().decode(takeOut(exports, kept));
    },
    welcome: (player) => takeOut(exports, exports.room_welcome(player)),
  };
}
