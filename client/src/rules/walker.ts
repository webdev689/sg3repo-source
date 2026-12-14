// How a body walks, runs, crouches, jumps, mantles and vaults, in the page: the walker's own WebAssembly
// (`crates/walker-wasm`), the same to the bit as the crate natively. The module is held to the exports and the layout
// this build was made with before anything runs it; one exchange buffer is reserved for good, and read through a fresh
// view each time, as the module's memory may grow and move between two calls.

import {
  BLOCK_BOTTOM,
  BLOCK_FLOATS,
  BLOCK_MAX_X,
  BLOCK_MAX_Y,
  BLOCK_MIN_X,
  BLOCK_MIN_Y,
  BLOCK_TOP,
  BODY_CROUCHED,
  BODY_EYE,
  BODY_FACING,
  BODY_FLOATS,
  BODY_POSE,
  BODY_PROGRESS,
  BODY_SPEED,
  BODY_X,
  BODY_Y,
  BODY_Z,
  CONTROLS_CROUCH,
  CONTROLS_FORWARD,
  CONTROLS_JUMP,
  CONTROLS_RUN,
  CONTROLS_SIDEWAYS,
  CONTROLS_YAW,
  POSES,
  STANDING,
  STEP_FLOATS,
  WALKER_LAYOUT,
} from '../../../generated/messages/ts/walkerLayout.ts';
import { exportsUnlike, takeOut } from '../../../shared/doors.ts';

/** A body's numbers in the walker's layout, exact: `BODY_FLOATS` of them. Read one with `readBody`. */
export type Body = Float64Array;

/** What the player holds for a tick: forward and sideways relative to where it looks, each -1 to 1; the look's bearing
 *  in radians clockwise from north; and whether the run, the crouch and the jump are held. A held jump mantles or
 *  vaults a block in reach ahead, as the walker decides. */
export interface Held {
  readonly forward: number;
  readonly sideways: number;
  readonly yaw: number;
  readonly run: boolean;
  readonly crouch: boolean;
  readonly jump: boolean;
}

/** A block of the course: its footprint (x east, y south, metres), its top, and its underside, at the ground for a
 *  block standing on it, over it for a slab a body walks under. */
export interface Block {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly top: number;
  readonly bottom: number;
}

/** How a body shows, by the move the forge draws for it. */
export type Pose = (typeof POSES)[number];

/** What a body reads as: its feet (x east, y south, z up), the way it faces, its speed along the ground, its pose,
 *  how far it is through a mantle or a vault (0 to 1), its eye over its feet, and whether it is crouched. */
export interface Reading {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: number;
  readonly speed: number;
  readonly pose: Pose;
  readonly progress: number;
  readonly eye: number;
  readonly crouched: boolean;
}

export interface Walker {
  /** Sets the course the walker steps bodies on, in place of any before. Throws, keeping the course before, if a
   *  block's number is not finite or the block is turned inside out. */
  setCourse(blocks: readonly Block[]): void;
  /** The body one tick on under `held`: a new body, `body` left as it was. */
  step(body: Body, held: Held): Body;
}

/** A body standing settled with its feet at (x, y, z), facing `facing`, so a jump lifts it at once. */
export function standingAt(x: number, y: number, z: number, facing: number): Body {
  const body = Float64Array.from(STANDING);
  [body[BODY_X], body[BODY_Y], body[BODY_Z], body[BODY_FACING]] = [x, y, z, facing];
  return body;
}

/** What `body` reads as. */
export function readBody(body: Body): Reading {
  const number = (index: number): number => body[index] ?? 0;
  return {
    x: number(BODY_X),
    y: number(BODY_Y),
    z: number(BODY_Z),
    facing: number(BODY_FACING),
    speed: number(BODY_SPEED),
    pose: POSES[number(BODY_POSE)] ?? 'idle',
    progress: number(BODY_PROGRESS),
    eye: number(BODY_EYE),
    crouched: number(BODY_CROUCHED) > 0.5,
  };
}

/** The module's exports, as the walker is called. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  walker_step(address: number, length: number): number;
  walker_course(address: number, length: number): number;
  walker_layout(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  walker_step: 'function',
  walker_course: 'function',
  walker_layout: 'function',
};

const STEP_BYTES = STEP_FLOATS * 8;

/** A block's numbers, in the layout's order. */
function blockFloats(block: Block): number[] {
  const floats = Array<number>(BLOCK_FLOATS).fill(0);
  [floats[BLOCK_MIN_X], floats[BLOCK_MIN_Y], floats[BLOCK_MAX_X]] = [block.minX, block.minY, block.maxX];
  [floats[BLOCK_MAX_Y], floats[BLOCK_TOP], floats[BLOCK_BOTTOM]] = [block.maxY, block.top, block.bottom];
  return floats;
}

/** The walker of the compiled `walker-wasm` module, on open ground until a course is set. Throws if the module is
 *  not the one this build was made with: other exports, or its numbers laid out otherwise than `layout`, the layout
 *  this build reads them by. */
export function walkerFrom(module: WebAssembly.Module, layout: readonly number[] = WALKER_LAYOUT): Walker {
  const problems = exportsUnlike(module, KINDS);
  if (problems.length > 0) throw new Error(`walker.wasm is not the walker's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  const laid = new DataView(takeOut(exports, exports.walker_layout()).buffer);
  const numbers = Array.from({ length: laid.byteLength / 4 }, (_number, index) => laid.getUint32(index * 4, true));
  if (numbers.join() !== layout.join())
    throw new Error(`walker.wasm lays its numbers out as ${numbers.join()}, this build as ${layout.join()}`);
  const exchange = exports.reserve(STEP_BYTES);
  return {
    setCourse(blocks) {
      const floats = blocks.flatMap(blockFloats);
      const length = floats.length * 8;
      const address = exports.reserve(length);
      try {
        const view = new DataView(exports.memory.buffer, address, length);
        floats.forEach((number, index) => view.setFloat64(index * 8, number, true));
        const coursed = exports.walker_course(address, length);
        if (coursed !== 0) throw new Error(`walker.wasm refused the course, answering ${coursed}`);
      } finally {
        exports.release(address, length);
      }
    },
    step(body, held) {
      // The module's bytes need not sit on an 8-byte boundary, and are little-endian: a DataView reads both right.
      const view = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      body.forEach((number, index) => view.setFloat64(index * 8, number, true));
      const controls = (index: number, number: number): void =>
        view.setFloat64((BODY_FLOATS + index) * 8, number, true);
      controls(CONTROLS_FORWARD, held.forward);
      controls(CONTROLS_SIDEWAYS, held.sideways);
      controls(CONTROLS_YAW, held.yaw);
      controls(CONTROLS_RUN, held.run ? 1 : 0);
      controls(CONTROLS_CROUCH, held.crouch ? 1 : 0);
      controls(CONTROLS_JUMP, held.jump ? 1 : 0);
      const stepped = exports.walker_step(exchange, STEP_BYTES);
      if (stepped !== 0) throw new Error(`walker.wasm refused a step, answering ${stepped}`);
      const after = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      return Float64Array.from({ length: BODY_FLOATS }, (_number, index) => after.getFloat64(index * 8, true));
    },
  };
}

/** The walker's module did not download or compile: the connection's doing, or a cache's, not the module's. */
export class WalkerNotLoaded extends Error {}

/** The walker, fetched and compiled as the page starts. Vite names the built module by its content, and serves it in
 *  development revalidated each time, so a cache never hands a new page an old module. Throws `WalkerNotLoaded`
 *  where the module does not download or compile. */
export async function loadWalker(): Promise<Walker> {
  const module = await WebAssembly.compileStreaming(
    fetch(new URL('../../../generated/wasm/walker.wasm', import.meta.url)),
  ).catch((error: unknown) => {
    throw new WalkerNotLoaded(`walker.wasm did not load: ${String(error)}`);
  });
  return walkerFrom(module);
}
