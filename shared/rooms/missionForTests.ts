// A page's run of the mission for the rooms' tests, stepped through the mission's own WebAssembly as the page's rules
// step it (`client/src/rules/mission.ts`, which shared code may not import): made from what a welcome says the room
// made the player's from, so the fingerprints a test page sends are the ones the room's run comes out with.

import { takeOut } from '../doors.ts';
import { MISSION_WASM } from './roomWasmForTests.ts';

interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  mission_make(address: number, length: number): number;
  mission_tick(address: number, length: number): number;
  mission_events(): bigint;
  mission_fingerprint(): bigint;
}

/** A run: `tick` steps it with an input, as the page's JSON, and gives its fingerprint after. */
export interface PageRun {
  tick(input?: object): bigint;
}

/** A run made, as a page makes it, from the file a welcome names (its JSON, or null), the settings, and the seed. */
export function pageRun(saved: string | null, options: object, seed: number): PageRun {
  const exports = new WebAssembly.Instance(MISSION_WASM, {}).exports as unknown as Exports;
  const handed = (value: unknown, call: (address: number, length: number) => number): void => {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const address = exports.reserve(bytes.length);
    new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
    const answer = call(address, bytes.length);
    exports.release(address, bytes.length);
    if (answer !== 0) throw new Error(`mission.wasm refused ${JSON.stringify(value)}: ${answer}`);
  };
  handed(
    { saved: saved === null ? null : (JSON.parse(saved) as unknown), options, seed },
    exports.mission_make.bind(exports),
  );
  return {
    tick(input = {}) {
      handed(input, exports.mission_tick.bind(exports));
      takeOut(exports, exports.mission_events());
      return BigInt.asUintN(64, exports.mission_fingerprint());
    },
  };
}
