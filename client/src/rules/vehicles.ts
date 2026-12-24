// The vehicles, the soldiers on the player's side and the running fight from a turret, as the rules write them into
// the run's state (`vehicle.rs`, `allies.rs`, `pursuit.rs`), each present only while a mission has it. Metres, a
// vehicle at yaw 0 facing -z.
import type { Gun } from './mission.ts';

type Place = readonly [x: number, y: number, z: number];

export interface VehicleState {
  readonly id: number;
  readonly frame: 'panther' | 'meerkat';
  /** Whose colours it wears: none is the player's own side. */
  readonly side: Gun | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly hp: number;
  readonly full: number;
  readonly running: boolean;
  /** Metres a second ahead, and sideways to its right. */
  readonly speed: number;
  readonly slip: number;
  readonly yawRate: number;
  readonly steer: number;
  readonly throttle: number;
  readonly braking: number;
  readonly gear: number;
  readonly rpm: number;
  /** Nose up and right side up, radians. */
  readonly pitch: number;
  readonly roll: number;
  readonly skid: number;
  /** Metres each side has rolled. */
  readonly left: number;
  readonly right: number;
  /** Its `yaw` is the world's, not the hull's. `heat` locks the gun at 1. */
  readonly turret: {
    readonly yaw: number;
    readonly pitch: number;
    readonly heat: number;
    readonly locked: boolean;
    readonly wait: number;
    readonly fired: number | null;
  };
  readonly struck: number | null;
  readonly wrecked: number | null;
}

/** A soldier sent down to help. */
export interface AllyState {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Seconds since it stepped out, below zero until it does. */
  readonly t: number;
  readonly facing: number;
  readonly heading: number;
  /** Metres walked. */
  readonly step: number;
  readonly cool: number;
  readonly moving: boolean;
  readonly aim?: Place;
  readonly fired?: number;
  readonly tracer?: Place;
  readonly aboard: boolean;
}

/** A wave of a road's line: how far it swings, metres of road to a radian of it, and where it starts. */
type Wave = readonly [high: number, long: number, at: number];

export interface RoadState {
  readonly bends: readonly Wave[];
  readonly hills: readonly Wave[];
  readonly base: number;
  /** Half the driven width. */
  readonly half: number;
}

/** A vehicle giving chase, by its number, and what it is doing. */
export interface RaiderState {
  readonly id: number;
  readonly duty: 'close' | 'hold' | 'warn' | 'fire' | 'open' | 'ram' | 'down';
  readonly age: number;
  readonly cool: number;
  /** How far through its warning it is, 0 to 1. */
  readonly charge: number;
  readonly taken: number;
  readonly bursts: number;
  readonly tracer?: Place;
}

/** What whoever mans a turret sees by (`vehicle/turret.rs`). */
export interface SightsState {
  /** The boom the camera hangs on: its length, how far beside and over the hull it starts, and how far under the look
   *  it runs. */
  readonly boom: readonly [arm: number, side: number, high: number, tip: number];
  /** How far down and up the gun looks. */
  readonly tilt: readonly [down: number, up: number];
  /** How far the camera has closed to the sights, 0 to 1. */
  readonly close: number;
  readonly target: Place;
  /** The one the crosshair is on. */
  readonly marked: number | null;
}

/** A tank's shell in the air. */
export interface ShellState {
  readonly from: Place;
  readonly to: Place;
  readonly born: number;
  readonly lands: number;
}

/** A chase down a road, fought from the turret of the vehicle `ride`. */
export interface PursuitState extends SightsState {
  readonly road: RoadState;
  readonly ride: number;
  readonly pace: number;
  readonly raiders: readonly RaiderState[];
  readonly shells: readonly ShellState[];
  /** A vehicle called down from orbit, and when it was called. It is one of the vehicles from when it lands. */
  readonly fall?: Pick<VehicleState, 'frame' | 'side' | 'x' | 'z'> & { readonly at: number };
  readonly hurtAt: number;
  /** When the script sends what it sends next. */
  readonly due: number;
}

type Side = 'ours' | 'theirs';
/** Whoever drives a vehicle of a fight for command posts, and what its gun is doing. */
export interface CrewState extends Pick<RaiderState, 'id' | 'age' | 'charge'> {
  readonly side: Side;
  readonly duty: 'hold' | 'warn' | 'fire' | 'open';
  /** Where its last round went. */
  readonly tracer: Place;
  /** The pad of whoever of the squad has its gun. */
  readonly pad: number | null;
}
/** The vehicles of such a fight (`conquest/armour.rs`): its motor pool, their crews, those coming down and the shells
 *  in the air. */
export interface ArmourState {
  /** The post whose holder has Panthers sent down, and the seconds until the next. */
  readonly pool: { readonly post: number; readonly wait: number } | null;
  readonly crews: readonly CrewState[];
  readonly falls: readonly (Pick<VehicleState, 'frame' | 'x' | 'z' | 'yaw'> & {
    readonly side: Side;
    readonly at: number;
  })[];
  readonly shells: readonly ShellState[];
}

/** Whatever of these a run has. */
export interface MotorState {
  readonly vehicles?: readonly VehicleState[];
  readonly allies?: readonly AllyState[];
  readonly pursuit?: PursuitState;
  /** The player carries a Repair Tool. */
  readonly tool?: true;
}
