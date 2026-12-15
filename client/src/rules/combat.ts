// How a fighter steps in the page: combat's own WebAssembly (`crates/combat-wasm`), its body by the walker and then
// its arms, the same to the bit as the crate natively and as the room steps each player, so the page predicts what the
// room will decide. The module is held to the exports and the layouts this build was made with before anything runs
// it; one exchange buffer is reserved for good, and read through a fresh view each time, as the module's memory may
// grow and move between two calls.

import {
  ARMS_AIM,
  ARMS_ASK,
  ARMS_CONTROLS_FLOATS,
  ARMS_FIRE_HELD,
  ARMS_FIRE_PRESSED,
  ARMS_FRAME,
  ARMS_HAND,
  ARMS_HOLDING,
  ARMS_LANDED,
  ARMS_LOOK_PITCH,
  ARMS_MOVED,
  ARMS_MOVING,
  ARMS_DRAWING,
  ARMS_PITCH,
  ARMS_PULLED,
  ARMS_RAISED,
  ARMS_RELOAD,
  ARMS_RIFLE,
  ARMS_CLOCK,
  ARMS_SHOT,
  ARMS_SPENT,
  ARMS_SWING_HELD,
  ARMS_SWING_PRESSED,
  ARMS_SWINGING,
  ARMS_SWINGS,
  ARMS_SWUNG,
  ARMS_WANTED,
  ARMS_WAY,
  ARMS_YAW,
  ASKS,
  BLADE_DRAW_TICKS,
  COMBAT_LAYOUT,
  FIGHTER_ARMS,
  FIGHTER_FLOATS,
  FIGHTER_STEP_FLOATS,
  RAISE_TICKS,
  RELOAD_TICKS,
  RIFLE_DRAW_TICKS,
  STOWED,
  WAYS,
  WEAPONS,
} from '../../../generated/messages/ts/combatLayout.ts';
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import {
  BLOCK_BOTTOM,
  BLOCK_FLOATS,
  BLOCK_MAX_X,
  BLOCK_MAX_Y,
  BLOCK_MIN_X,
  BLOCK_MIN_Y,
  BLOCK_TOP,
  BODY_FLOATS,
  BODY_POSE,
  CONTROLS_CROUCH,
  CONTROLS_FLOATS,
  CONTROLS_FORWARD,
  CONTROLS_JUMP,
  CONTROLS_RUN,
  CONTROLS_SIDEWAYS,
  CONTROLS_YAW,
} from '../../../generated/messages/ts/walkerLayout.ts';
import { exportsUnlike, takeOut } from '../../../shared/doors.ts';
import type { Block, Body } from './walker.ts';

/** A fighter's numbers, exact: its body's in the walker's layout, then its arms' in combat's, `FIGHTER_FLOATS` in
 *  all. A fighter is a body: what reads a body reads its first numbers. Read its arms with `readArms`. */
export type Fighter = Body;

/** What a fighter can hold in hand: nothing, the blade or the rifle. Both are always carried. */
export type Weapon = (typeof WEAPONS)[number];
/** The way a swing comes, by its place in the chain the swings run through. */
export type Way = (typeof WAYS)[number];
/** What the player asks of their weapons in a tick: nothing; a weapon's own key, which draws it or puts it away; the
 *  ready key, which puts the weapon wanted away or draws the last one held; or a weapon, or none, wanted outright. */
export type ArmsAsk = (typeof ASKS)[number];

/** A button in a tick: pressed since the tick before, and held. */
export interface Button {
  readonly pressed: boolean;
  readonly held: boolean;
}

/** What the player does with their weapons in a tick: the ask, the swing's and the fire's buttons, the aim held, the
 *  reload pressed, and how far down the look tilts (negative up). */
export interface ArmsHeld {
  readonly ask: ArmsAsk;
  readonly swing: Button;
  readonly fire: Button;
  readonly aim: boolean;
  readonly reload: boolean;
  readonly pitch: number;
}

/** Nothing asked, pressed or held. */
export const IDLE: ArmsHeld = {
  ask: 'nothing',
  swing: { pressed: false, held: false },
  fire: { pressed: false, held: false },
  aim: false,
  reload: false,
  pitch: 0,
};

/** What the player holds for a tick: forward and sideways relative to where it looks, each -1 to 1; the look's bearing
 *  in radians clockwise from north; whether the run, the crouch and the jump are held, a held jump mantling or
 *  vaulting a block in reach ahead, as the walker decides; and what it does with its weapons. */
export interface Held {
  readonly forward: number;
  readonly sideways: number;
  readonly yaw: number;
  readonly run: boolean;
  readonly crouch: boolean;
  readonly jump: boolean;
  readonly arms: ArmsHeld;
}

/** What a fighter's arms read as: the weapon wanted, the one in hand, and the one ready (in hand, with no draw or
 *  holster under way); a draw or a holster under way, how far through, 0 to 1; the swing under way, its way and its
 *  seconds in, and how many swings have begun; the rifle's shot frame, how far through its reload (0 to 1, null
 *  outside it) and the rounds gone from its magazine; the aim held, how far the rifle has risen to its sights, 0 to
 *  1, and where the player looks (its bearing and its tilt, radians); and what its last tick did: a blow landed, a
 *  round's shot showed, the trigger let a round go. */
export interface ArmsReading {
  readonly wanted: Weapon;
  readonly hand: Weapon;
  readonly ready: Weapon;
  readonly moving: {
    readonly weapon: Exclude<Weapon, 'none'>;
    readonly draw: boolean;
    readonly progress: number;
  } | null;
  readonly swing: { readonly way: Way; readonly elapsed: number } | null;
  readonly swings: number;
  readonly rifle: {
    readonly firing: boolean;
    readonly frame: number;
    readonly reloading: number | null;
    readonly spent: number;
  };
  readonly aim: { readonly holding: boolean; readonly raised: number; readonly yaw: number; readonly pitch: number };
  readonly did: { readonly landed: boolean; readonly shot: boolean; readonly pulled: boolean };
}

/** The rifle's action by its number. */
const ACTIONS = ['idle', 'firing', 'reloading'] as const;

/** What `fighter`'s arms read as. */
export function readArms(fighter: Fighter): ArmsReading {
  const number = (index: number): number => fighter[FIGHTER_ARMS + index] ?? 0;
  const flag = (index: number): boolean => number(index) > 0.5;
  const weapon = (index: number): Weapon => WEAPONS[number(index)] ?? 'none';
  const moving = weapon(ARMS_MOVING);
  const hand = weapon(ARMS_HAND);
  const action = ACTIONS[number(ARMS_RIFLE)] ?? 'idle';
  return {
    wanted: weapon(ARMS_WANTED),
    hand,
    ready: moving === 'none' ? hand : 'none',
    moving:
      moving === 'none'
        ? null
        : {
            weapon: moving,
            draw: flag(ARMS_DRAWING),
            progress: number(ARMS_MOVED) / (moving === 'blade' ? BLADE_DRAW_TICKS : RIFLE_DRAW_TICKS),
          },
    swing: flag(ARMS_SWINGING)
      ? { way: WAYS[number(ARMS_WAY)] ?? 'left', elapsed: number(ARMS_SWUNG) / TICK_HZ }
      : null,
    swings: number(ARMS_SWINGS),
    rifle: {
      firing: action === 'firing',
      frame: number(ARMS_FRAME),
      reloading: action === 'reloading' ? Math.min(1, number(ARMS_CLOCK) / RELOAD_TICKS) : null,
      spent: number(ARMS_SPENT),
    },
    aim: {
      holding: flag(ARMS_HOLDING),
      raised: number(ARMS_RAISED) / RAISE_TICKS,
      yaw: number(ARMS_YAW),
      pitch: number(ARMS_PITCH),
    },
    did: { landed: flag(ARMS_LANDED), shot: flag(ARMS_SHOT), pulled: flag(ARMS_PULLED) },
  };
}

/** `body` as a fighter with its arms as everyone's start: empty hands, both weapons stowed, the rifle loaded. */
export function armed(body: Body): Fighter {
  const fighter = new Float64Array(FIGHTER_FLOATS);
  fighter.set(body.subarray(0, BODY_FLOATS));
  fighter.set(STOWED, FIGHTER_ARMS);
  return fighter;
}

/** Whether two fighters are in the same state to the bit, every number before what their body reads as and before
 *  what their arms did: a zero's sign and every last digit count. */
export function sameBits(one: Fighter, other: Fighter): boolean {
  const words = (fighter: Fighter, from: number, to: number): Uint32Array =>
    new Uint32Array(fighter.buffer, fighter.byteOffset + from * 8, 2 * (to - from));
  const same = (from: number, to: number): boolean => {
    const right = words(other, from, to);
    return words(one, from, to).every((word, index) => word === right[index]);
  };
  return same(0, BODY_POSE) && same(FIGHTER_ARMS, FIGHTER_ARMS + ARMS_LANDED);
}

export interface Combat {
  /** Sets the course the fighters step on, in place of any before. Throws, keeping the course before, if a block's
   *  number is not finite or the block is turned inside out. */
  setCourse(blocks: readonly Block[]): void;
  /** The fighter one tick on under `held`: a new fighter, `fighter` left as it was. */
  step(fighter: Fighter, held: Held): Fighter;
  /** `fighter` with what its body reads as (its pose, progress, speed and eye) written as a step writes them, and
   *  nothing of what its arms did, for one not stepped here, as the room's word: a new fighter, `fighter` left as it
   *  was. Throws if it is no fighter. */
  fill(fighter: Fighter): Fighter;
}

/** The module's exports, as combat is called. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  combat_step(address: number, length: number): number;
  combat_fill(address: number, length: number): number;
  combat_course(address: number, length: number): number;
  combat_layout(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  combat_step: 'function',
  combat_fill: 'function',
  combat_course: 'function',
  combat_layout: 'function',
};

const STEP_BYTES = FIGHTER_STEP_FLOATS * 8;
const FIGHTER_BYTES = FIGHTER_FLOATS * 8;

/** A block's numbers, in the layout's order. */
function blockFloats(block: Block): number[] {
  const floats = Array<number>(BLOCK_FLOATS).fill(0);
  [floats[BLOCK_MIN_X], floats[BLOCK_MIN_Y], floats[BLOCK_MAX_X]] = [block.minX, block.minY, block.maxX];
  [floats[BLOCK_MAX_Y], floats[BLOCK_TOP], floats[BLOCK_BOTTOM]] = [block.maxY, block.top, block.bottom];
  return floats;
}

/** The arms' controls `held` makes, in the layout's order. */
function armsFloats({ ask, swing, fire, aim, reload, pitch }: ArmsHeld): number[] {
  const floats = Array<number>(ARMS_CONTROLS_FLOATS).fill(0);
  [floats[ARMS_ASK], floats[ARMS_SWING_PRESSED], floats[ARMS_SWING_HELD]] = [
    ASKS.indexOf(ask),
    Number(swing.pressed),
    Number(swing.held),
  ];
  [floats[ARMS_FIRE_PRESSED], floats[ARMS_FIRE_HELD]] = [Number(fire.pressed), Number(fire.held)];
  [floats[ARMS_AIM], floats[ARMS_RELOAD], floats[ARMS_LOOK_PITCH]] = [Number(aim), Number(reload), pitch];
  return floats;
}

/** Combat of the compiled `combat-wasm` module, on open ground until a course is set. Throws if the module is not
 *  the one this build was made with: other exports, or its numbers laid out otherwise than `layout`, the walker's
 *  layout and then combat's, as this build reads them. */
export function combatFrom(module: WebAssembly.Module, layout: readonly number[] = COMBAT_LAYOUT): Combat {
  const problems = exportsUnlike(module, KINDS);
  if (problems.length > 0) throw new Error(`combat.wasm is not combat's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  const laid = new DataView(takeOut(exports, exports.combat_layout()).buffer);
  const numbers = Array.from({ length: laid.byteLength / 4 }, (_number, index) => laid.getUint32(index * 4, true));
  if (numbers.join() !== layout.join())
    throw new Error(`combat.wasm lays its numbers out as ${numbers.join()}, this build as ${layout.join()}`);
  const exchange = exports.reserve(STEP_BYTES);
  /** Writes `numbers` into the exchange buffer from `start` on, through `view`. */
  const written = (view: DataView, numbers: ArrayLike<number>, start = 0): void =>
    Array.from(numbers).forEach((number, index) => view.setFloat64((start + index) * 8, number, true));
  /** The fighter the exchange buffer holds now. */
  const fighterBack = (): Fighter => {
    const after = new DataView(exports.memory.buffer, exchange, FIGHTER_BYTES);
    return Float64Array.from({ length: FIGHTER_FLOATS }, (_number, index) => after.getFloat64(index * 8, true));
  };
  return {
    setCourse(blocks) {
      const floats = blocks.flatMap(blockFloats);
      const length = floats.length * 8;
      const address = exports.reserve(length);
      try {
        written(new DataView(exports.memory.buffer, address, length), floats);
        const coursed = exports.combat_course(address, length);
        if (coursed !== 0) throw new Error(`combat.wasm refused the course, answering ${coursed}`);
      } finally {
        exports.release(address, length);
      }
    },
    step(fighter, held) {
      // The module's bytes need not sit on an 8-byte boundary, and are little-endian: a DataView reads both right.
      const view = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      written(view, fighter.subarray(0, FIGHTER_FLOATS));
      const walker = Array<number>(CONTROLS_FLOATS).fill(0);
      [walker[CONTROLS_FORWARD], walker[CONTROLS_SIDEWAYS], walker[CONTROLS_YAW]] = [
        held.forward,
        held.sideways,
        held.yaw,
      ];
      [walker[CONTROLS_RUN], walker[CONTROLS_CROUCH], walker[CONTROLS_JUMP]] = [
        Number(held.run),
        Number(held.crouch),
        Number(held.jump),
      ];
      written(view, walker, FIGHTER_FLOATS);
      written(view, armsFloats(held.arms), FIGHTER_FLOATS + CONTROLS_FLOATS);
      const stepped = exports.combat_step(exchange, STEP_BYTES);
      if (stepped !== 0) throw new Error(`combat.wasm refused a step, answering ${stepped}`);
      return fighterBack();
    },
    fill(fighter) {
      written(new DataView(exports.memory.buffer, exchange, FIGHTER_BYTES), fighter.subarray(0, FIGHTER_FLOATS));
      const filled = exports.combat_fill(exchange, FIGHTER_BYTES);
      if (filled !== 0) throw new Error(`combat.wasm refused to fill a fighter, answering ${filled}`);
      return fighterBack();
    },
  };
}

/** Combat's module did not download or compile: the connection's doing, or a cache's, not the module's. */
export class CombatNotLoaded extends Error {}

/** Combat, fetched and compiled as the page starts. Vite names the built module by its content, and serves it in
 *  development revalidated each time, so a cache never hands a new page an old module. Throws `CombatNotLoaded`
 *  where the module does not download or compile. */
export async function loadCombat(): Promise<Combat> {
  const module = await WebAssembly.compileStreaming(
    fetch(new URL('../../../generated/wasm/combat.wasm', import.meta.url)),
  ).catch((error: unknown) => {
    throw new CombatNotLoaded(`combat.wasm did not load: ${String(error)}`);
  });
  return combatFrom(module);
}
