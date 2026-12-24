// The rooms' WebAssembly (`crates/room-wasm`) in an instance of its own, whichever of the two rooms it holds: one that
// runs each player's own campaign (`roomDoor.ts`), or one that runs the mission a Company shares (`companyDoor.ts`). A
// message or a file is lent into the module's memory and given back whatever happens, and memory is read through a
// fresh view each time, as it may grow and move between two calls.

import { exportsUnlike } from '../doors.ts';

/** The module's exports, as its doors call them. */
export interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  room_open(seed: number): void;
  room_join(options: number, address: number, length: number): number;
  room_leave(player: number): number;
  room_let_go(ticks: number): void;
  room_input(player: number, address: number, length: number): number;
  room_received(player: number): number;
  room_tick(): number;
  room_stepped_for(player: number): bigint;
  room_disagreed(player: number): number;
  room_kept(player: number): bigint;
  room_welcome(player: number): bigint;
  room_layout(): bigint;
  company_open(
    ...lent: [land: number, size: number, orders: number, size: number, manifest: number, size: number, seed: number]
  ): number;
  company_hear(seat: number, address: number, length: number): number;
  company_received(seat: number): number;
  company_leave(seat: number): void;
  company_tick(): number;
  company_news(): bigint;
  company_piece(from: number): bigint;
  company_ended(): number;
  company_aftermath(): bigint;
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
  room_stepped_for: 'function',
  room_disagreed: 'function',
  room_kept: 'function',
  room_welcome: 'function',
  room_layout: 'function',
  company_open: 'function',
  company_hear: 'function',
  company_received: 'function',
  company_leave: 'function',
  company_tick: 'function',
  company_news: 'function',
  company_piece: 'function',
  company_ended: 'function',
  company_aftermath: 'function',
};

/** A new instance of the module, and how bytes are lent to it. */
export interface RoomWasm {
  readonly exports: Exports;
  /** Copies bytes into the module, runs `use` on where they are, and gives the memory back. */
  readonly lend: <T>(bytes: Uint8Array, use: (address: number) => T) => T;
}

/** Throws if the module is not the one its doors were written for. */
export function roomWasm(module: WebAssembly.Module): RoomWasm {
  const problems = exportsUnlike(module, KINDS);
  if (problems.length > 0) throw new Error(`room.wasm is not the room's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  return {
    exports,
    lend(bytes, use) {
      const address = exports.reserve(bytes.length);
      try {
        new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
        return use(address);
      } finally {
        exports.release(address, bytes.length);
      }
    },
  };
}
