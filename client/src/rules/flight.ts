// How a craft flies and fights practice drones, in the page: the flight's own WebAssembly (`crates/flight-wasm`), the
// same to the bit as the crate natively. The module is held to the exports and the layout this build was made with
// before anything runs it; one exchange buffer is reserved for good, and read through a fresh view each time, as the
// module's memory may grow and move between two calls.

import {
  BOLT_FLOATS,
  BOLT_LIFE,
  BOLT_VX,
  BOLT_VY,
  BOLT_VZ,
  BOLT_X,
  BOLT_Y,
  BOLT_Z,
  BOLTS,
  BOLTS_AT,
  CONTROLS_BLASTER,
  CONTROLS_BOOST,
  CONTROLS_FORWARD,
  CONTROLS_GEAR,
  CONTROLS_LIFT,
  CONTROLS_MISSILE,
  CONTROLS_PHASER,
  CONTROLS_PITCH,
  CONTROLS_ROLL,
  CONTROLS_STRAFE,
  CONTROLS_YAW,
  CRAFT_AIM,
  CRAFT_AIM_TICKS,
  CRAFT_BEAM,
  CRAFT_DOORS,
  CRAFT_GEAR,
  CRAFT_GUN_WAIT,
  CRAFT_HEAT,
  CRAFT_JETS,
  CRAFT_LOCK,
  CRAFT_NEXT_GUN,
  CRAFT_OVERHEATED,
  CRAFT_PITCH_RATE,
  CRAFT_QW,
  CRAFT_QX,
  CRAFT_QY,
  CRAFT_QZ,
  CRAFT_RACK,
  CRAFT_ROLL_RATE,
  CRAFT_SPEED,
  CRAFT_THRUST,
  CRAFT_VX,
  CRAFT_VY,
  CRAFT_VZ,
  CRAFT_X,
  CRAFT_Y,
  CRAFT_Z,
  CRAFT_YAW_RATE,
  FLIGHT_LAYOUT,
  HIT_FLOATS,
  HIT_KIND,
  HIT_KINDS,
  HIT_X,
  HIT_Y,
  HIT_Z,
  HITS,
  HITS_AT,
  JETS,
  MISSILE_FLOATS,
  MISSILE_LIFE,
  MISSILE_LOCK,
  MISSILE_VX,
  MISSILE_VY,
  MISSILE_VZ,
  MISSILE_X,
  MISSILE_Y,
  MISSILE_Z,
  MISSILES,
  MISSILES_AT,
  START_WORLD,
  STEP_FLOATS,
  TARGET_FLOATS,
  TARGET_HP,
  TARGET_X,
  TARGET_Y,
  TARGET_Z,
  TARGETS,
  TARGETS_AT,
  THRUSTS,
  WORLD_FLOATS,
} from '../../../generated/messages/ts/flightLayout.ts';
import { exportsUnlike, takeOut } from '../../../shared/doors.ts';

/** A world's numbers in the flight's layout, exact: `WORLD_FLOATS` of them. Read it with the readers below. */
export type World = Float64Array;

/** Three numbers: metres, or metres a second; x east, y north, z up. */
export type Vector = readonly [number, number, number];

/** What the player holds for a tick. Each axis is -1 to 1: forward (the main engines, or the retro back), strafe
 *  right, lift up, yaw the nose right, pitch the nose up, roll the right wing down; the mouse gives yaw and pitch as
 *  a virtual stick. Then the boost, the gear wanted down (the page keeps the toggle) and each weapon's trigger. */
export interface Held {
  readonly forward: number;
  readonly strafe: number;
  readonly lift: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly boost: boolean;
  readonly gear: boolean;
  readonly blaster: boolean;
  readonly missile: boolean;
  readonly phaser: boolean;
}

export type Thrust = (typeof THRUSTS)[number];
export type Jet = (typeof JETS)[number];
export type HitKind = (typeof HIT_KINDS)[number];

/** What the craft reads as: where it is and its velocity; its turn, body to world, as a quaternion (w, x, y, z), the
 *  body's +X its right, +Y its nose and +Z its top; its rates about those axes (pitch, roll, yaw), radians a second;
 *  its gear's and missile doors' shares down and open; its phaser's heat and whether it has overheated; the drone's
 *  slot it aims at and for how many ticks, and the drone's slot it has locked (or none); the ticks until a gun may
 *  fire and which fires next, so a page sees a gun fire as its wait starts again; the missiles in its rack; its
 *  engines' thrust; the jets firing; its beam's length (0 when off); and its speed. */
export interface Craft {
  readonly place: Vector;
  readonly velocity: Vector;
  readonly turn: readonly [number, number, number, number];
  readonly rates: Vector;
  readonly gear: number;
  readonly doors: number;
  readonly heat: number;
  readonly overheated: boolean;
  readonly aim: number | null;
  readonly aimTicks: number;
  readonly lock: number | null;
  readonly gunWait: number;
  readonly nextGun: 'left' | 'right';
  readonly rack: number;
  readonly thrust: Thrust;
  readonly jets: readonly Jet[];
  readonly beam: number;
  readonly speed: number;
}

/** A bolt in flight. */
export interface Bolt {
  readonly place: Vector;
  readonly velocity: Vector;
}

/** A missile in flight, and the slot of the drone it homes on, or none. */
export interface Missile extends Bolt {
  readonly lock: number | null;
}

/** A practice drone in its slot: where it is, its strength, and whether it is up or shot down and waiting. */
export interface Drone {
  readonly place: Vector;
  readonly hp: number;
  readonly live: boolean;
}

/** Where something hit this tick, and what. */
export interface Hit {
  readonly place: Vector;
  readonly kind: HitKind;
}

export interface Flight {
  /** The world one tick on under `held`: a new world, `world` left as it was. */
  step(world: World, held: Held): World;
}

/** The world as a flight starts: the craft at rest at the origin, level with its nose north, its gear down and its
 *  rack full, nothing in flight, every drone whole at its home. */
export function start(): World {
  return Float64Array.from(START_WORLD);
}

/** The three numbers of `world` at `base` plus each of `x`, `y` and `z`. */
const vector = (world: World, base: number, x: number, y: number, z: number): Vector => [
  world[base + x] ?? 0,
  world[base + y] ?? 0,
  world[base + z] ?? 0,
];

/** What the craft in `world` reads as. */
export function readCraft(world: World): Craft {
  const number = (index: number): number => world[index] ?? 0;
  const slot = (index: number): number | null => (number(index) < 0 ? null : number(index));
  const jets = number(CRAFT_JETS);
  return {
    place: vector(world, 0, CRAFT_X, CRAFT_Y, CRAFT_Z),
    velocity: vector(world, 0, CRAFT_VX, CRAFT_VY, CRAFT_VZ),
    turn: [number(CRAFT_QW), number(CRAFT_QX), number(CRAFT_QY), number(CRAFT_QZ)],
    rates: vector(world, 0, CRAFT_PITCH_RATE, CRAFT_ROLL_RATE, CRAFT_YAW_RATE),
    gear: number(CRAFT_GEAR),
    doors: number(CRAFT_DOORS),
    heat: number(CRAFT_HEAT),
    overheated: number(CRAFT_OVERHEATED) > 0.5,
    aim: slot(CRAFT_AIM),
    aimTicks: number(CRAFT_AIM_TICKS),
    lock: slot(CRAFT_LOCK),
    gunWait: number(CRAFT_GUN_WAIT),
    nextGun: number(CRAFT_NEXT_GUN) > 0.5 ? 'right' : 'left',
    rack: number(CRAFT_RACK),
    thrust: THRUSTS[number(CRAFT_THRUST)] ?? 'none',
    jets: JETS.filter((_jet, bit) => Math.floor(jets / 2 ** bit) % 2 === 1),
    beam: number(CRAFT_BEAM),
    speed: number(CRAFT_SPEED),
  };
}

/** The start of each of `count` slots of `floats` numbers from `from` on whose number at `life` is over 0. */
function liveSlots(world: World, from: number, count: number, floats: number, life: number): number[] {
  const slots = Array.from({ length: count }, (_slot, index) => from + index * floats);
  return slots.filter((base) => (world[base + life] ?? 0) > 0);
}

/** The bolts in flight in `world`. */
export function readBolts(world: World): Bolt[] {
  return liveSlots(world, BOLTS_AT, BOLTS, BOLT_FLOATS, BOLT_LIFE).map((base) => ({
    place: vector(world, base, BOLT_X, BOLT_Y, BOLT_Z),
    velocity: vector(world, base, BOLT_VX, BOLT_VY, BOLT_VZ),
  }));
}

/** The missiles in flight in `world`. */
export function readMissiles(world: World): Missile[] {
  return liveSlots(world, MISSILES_AT, MISSILES, MISSILE_FLOATS, MISSILE_LIFE).map((base) => {
    const lock = world[base + MISSILE_LOCK] ?? -1;
    return {
      place: vector(world, base, MISSILE_X, MISSILE_Y, MISSILE_Z),
      velocity: vector(world, base, MISSILE_VX, MISSILE_VY, MISSILE_VZ),
      lock: lock < 0 ? null : lock,
    };
  });
}

/** Every drone's slot in `world`, in order. */
export function readDrones(world: World): Drone[] {
  return Array.from({ length: TARGETS }, (_slot, index) => {
    const base = TARGETS_AT + index * TARGET_FLOATS;
    const strength = world[base + TARGET_HP] ?? 0;
    return { place: vector(world, base, TARGET_X, TARGET_Y, TARGET_Z), hp: strength, live: strength > 0 };
  });
}

/** Whether two worlds are the same to the bit in all the room sends of one: everything but the hits a step drew. */
export function sameWorld(one: World, other: World): boolean {
  const words = (world: World): Uint32Array => new Uint32Array(world.buffer, world.byteOffset, 2 * HITS_AT);
  const right = words(other);
  return words(one).every((word, index) => word === right[index]);
}

/** What hit this tick in `world`, in the order it hit. */
export function readHits(world: World): Hit[] {
  const slots = Array.from({ length: HITS }, (_slot, index) => HITS_AT + index * HIT_FLOATS);
  return slots
    .map((base) => ({
      place: vector(world, base, HIT_X, HIT_Y, HIT_Z),
      kind: HIT_KINDS[world[base + HIT_KIND] ?? 0] ?? 'none',
    }))
    .filter((hit) => hit.kind !== 'none');
}

/** The module's exports, as the flight is called. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  flight_step(address: number, length: number): number;
  flight_layout(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  flight_step: 'function',
  flight_layout: 'function',
};

const STEP_BYTES = STEP_FLOATS * 8;

/** The flight of the compiled `flight-wasm` module. Throws if the module is not the one this build was made with:
 *  other exports, or its numbers laid out otherwise than `layout`, the layout this build reads them by. */
export function flightFrom(module: WebAssembly.Module, layout: readonly number[] = FLIGHT_LAYOUT): Flight {
  const problems = exportsUnlike(module, KINDS);
  if (problems.length > 0) throw new Error(`flight.wasm is not the flight's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports;
  const laid = new DataView(takeOut(exports, exports.flight_layout()).buffer);
  const numbers = Array.from({ length: laid.byteLength / 4 }, (_number, index) => laid.getUint32(index * 4, true));
  if (numbers.join() !== layout.join())
    throw new Error(`flight.wasm lays its numbers out as ${numbers.join()}, this build as ${layout.join()}`);
  const exchange = exports.reserve(STEP_BYTES);
  return {
    step(world, held) {
      // The module's bytes need not sit on an 8-byte boundary, and are little-endian: a DataView reads both right.
      const view = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      world.forEach((number, index) => view.setFloat64(index * 8, number, true));
      const controls = (index: number, number: number): void =>
        view.setFloat64((WORLD_FLOATS + index) * 8, number, true);
      controls(CONTROLS_FORWARD, held.forward);
      controls(CONTROLS_STRAFE, held.strafe);
      controls(CONTROLS_LIFT, held.lift);
      controls(CONTROLS_YAW, held.yaw);
      controls(CONTROLS_PITCH, held.pitch);
      controls(CONTROLS_ROLL, held.roll);
      controls(CONTROLS_BOOST, held.boost ? 1 : 0);
      controls(CONTROLS_GEAR, held.gear ? 1 : 0);
      controls(CONTROLS_BLASTER, held.blaster ? 1 : 0);
      controls(CONTROLS_MISSILE, held.missile ? 1 : 0);
      controls(CONTROLS_PHASER, held.phaser ? 1 : 0);
      const stepped = exports.flight_step(exchange, STEP_BYTES);
      if (stepped !== 0) throw new Error(`flight.wasm refused a step, answering ${stepped}`);
      const after = new DataView(exports.memory.buffer, exchange, STEP_BYTES);
      return Float64Array.from({ length: WORLD_FLOATS }, (_number, index) => after.getFloat64(index * 8, true));
    },
  };
}

/** The flight's module did not download or compile: the connection's doing, or a cache's, not the module's. */
export class FlightNotLoaded extends Error {}

/** The flight, fetched and compiled as the page starts. Vite names the built module by its content, and serves it in
 *  development revalidated each time, so a cache never hands a new page an old module. Throws `FlightNotLoaded`
 *  where the module does not download or compile. */
export async function loadFlight(): Promise<Flight> {
  const module = await WebAssembly.compileStreaming(
    fetch(new URL('../../../generated/wasm/flight.wasm', import.meta.url)),
  ).catch((error: unknown) => {
    throw new FlightNotLoaded(`flight.wasm did not load: ${String(error)}`);
  });
  return flightFrom(module);
}
