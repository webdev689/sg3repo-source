// The game's rules in the page, for its prediction: the rules' own WebAssembly (`crates/rules-wasm`), the same rules
// the room runs, so a step here is the room's to the bit. The module is held to the exports and the layout this build
// was made with before anything runs it; one exchange buffer is reserved for good, and read through a fresh view each
// time, as the module's memory may grow and move between two calls.

import {
  CONTROLS_X,
  CONTROLS_Y,
  LAYOUT,
  PROBE_FLOATS,
  PROBE_VX,
  PROBE_VY,
  PROBE_X,
  PROBE_Y,
  STEP_FLOATS,
} from '../../../generated/messages/ts/layout.ts';
import { exportsUnlike, takeOut } from '../../../shared/doors.ts';

/** A probe's numbers in the rules' layout, exact: `PROBE_FLOATS` of them. */
export type Probe = Float64Array;

/** The controls of one tick: the two axes, each from -1 to 1, as the rules read them. */
export interface Controls {
  readonly x: number;
  readonly y: number;
}

/** No control held. */
export const NO_CONTROLS: Controls = { x: 0, y: 0 };

export interface Rules {
  /** The probe one tick on under `controls`: a new probe, `probe` left as it was. */
  step(probe: Probe, controls: Controls): Probe;
}

/** A probe from its numbers. */
export function probeOf(x: number, y: number, speedX: number, speedY: number): Probe {
  const probe = new Float64Array(PROBE_FLOATS);
  [probe[PROBE_X], probe[PROBE_Y], probe[PROBE_VX], probe[PROBE_VY]] = [x, y, speedX, speedY];
  return probe;
}

/** Where a probe is. */
export interface Place {
  readonly x: number;
  readonly y: number;
}

/** Where `probe` is. */
export const placeOf = (probe: Probe): Place => ({ x: probe[PROBE_X] ?? 0, y: probe[PROBE_Y] ?? 0 });

/** Whether two probes hold the same numbers to the bit: a zero's sign and every last digit count. */
export function sameBits(one: Probe, other: Probe): boolean {
  const [left, right] = [
    new Uint32Array(one.buffer, one.byteOffset, 2 * PROBE_FLOATS),
    new Uint32Array(other.buffer, other.byteOffset, 2 * PROBE_FLOATS),
  ];
  return left.every((word, index) => word === right[index]);
}

/** The module's exports, as the rules are called. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  rules_step(address: number, length: number): number;
  rules_layout(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  rules_step: 'function',
  rules_layout: 'function',
};

const STEP_BYTES = STEP_FLOATS * 8;

/** The rules of the compiled `rules-wasm` module. Throws if the module is not the one this build was made with: other
 *  exports, or its numbers laid out otherwise than `layout`, the layout this build reads them by. */
export function rulesFrom(module: WebAssembly.Module, layout: readonly number[] = LAYOUT): Rules {
  const problems = exportsUnlike(module, KINDS);
  if (problems.length > 0) throw new Error(`rules.wasm is not the rules' door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  const laid = new DataView(takeOut(exports, exports.rules_layout()).buffer);
  const numbers = Array.from({ length: laid.byteLength / 4 }, (_number, index) => laid.getUint32(index * 4, true));
  if (numbers.join() !== layout.join())
    throw new Error(`rules.wasm lays its numbers out as ${numbers.join()}, this build as ${layout.join()}`);
  const exchange = exports.reserve(STEP_BYTES);
  return {
    step(probe, controls) {
      // The module's bytes need not sit on an 8-byte boundary, and are little-endian: a DataView reads both right.
      const view = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      probe.forEach((number, index) => view.setFloat64(index * 8, number, true));
      view.setFloat64((PROBE_FLOATS + CONTROLS_X) * 8, controls.x, true);
      view.setFloat64((PROBE_FLOATS + CONTROLS_Y) * 8, controls.y, true);
      const stepped = exports.rules_step(exchange, STEP_BYTES);
      if (stepped !== 0) throw new Error(`rules.wasm refused a step, answering ${stepped}`);
      const after = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      return Float64Array.from({ length: PROBE_FLOATS }, (_number, index) => after.getFloat64(index * 8, true));
    },
  };
}

/** The rules' module did not download or compile: the connection's doing, or a cache's, not the module's. */
export class RulesNotLoaded extends Error {}

/** The rules, fetched and compiled as the game starts. Vite names the built module by its content, and serves it
 *  in development revalidated each time, so a cache never hands a new page an old module. Throws `RulesNotLoaded`
 *  where the module does not download or compile. */
export async function loadRules(): Promise<Rules> {
  const module = await WebAssembly.compileStreaming(
    fetch(new URL('../../../generated/wasm/rules.wasm', import.meta.url)),
  ).catch((error: unknown) => {
    throw new RulesNotLoaded(`rules.wasm did not load: ${String(error)}`);
  });
  return rulesFrom(module);
}
