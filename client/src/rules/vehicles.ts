// The vehicles, the soldiers on the player's side and the running fight from a turret, as the rules write them into
// the run's state (`vehicle.rs`, `allies.rs`, `pursuit.rs`), each present only while a mission has it. Metres, a
// vehicle at yaw 0 facing -z.
import type { Gun } from './mission.ts';

type Place = readonly [x: number, y: number, z: number];

export interface VehicleState {
  readonly id: number;
  readonly frame: 'panther' | 'meerkat' | 'mastiff';
  /** Whose colours it wears: none is the player's own side. */
  readonly side: Gun | null;
  /** It is the enemy's in a fight for ground, whatever it wears. */
  readonly hostile?: true;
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
  /** Metres each side has rolled. Both count travel on foot for a Mastiff. */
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
  /** What more there is of one that a commander called down, which is driven where its driver likes. */
  /** The fitted kit stays with an army chassis even when the crew leave it. */
  readonly arms?: Arms;
  readonly supplies?: Supplies;
  readonly roam?: RoamState;
}

/** What a pilot sees on the hull display and beside a damaged frame. */
export const frameName = { panther: 'Panther', meerkat: 'Meerkat', mastiff: 'Mastiff' } as const;
/** Common height of the army marker and callsign stack above each frame. */
export const aboveHull = (car: VehicleState) =>
  car.y + (car.frame === 'mastiff' ? 5.8 : car.frame === 'meerkat' ? 5.2 : 3.4);
/** Seconds to recharge from ignition, as in the Mastiff's drive. */
export const MASTIFF_RECHARGE = 5;
/** The share of a touchdown's half second still left above which both boots are planted together. */
export const MASTIFF_PLANTED = 0.64;

/** The walker keeps its own arm types. They have different muzzles, ballistics and stocks from the Meerkat. */
export type MastiffArms = 'machine' | 'repeater' | 'siege' | 'salvo';
export type Arms = 'roof' | 'rack' | 'auto' | 'cannon' | 'launcher' | MastiffArms;
export const isMastiffArm = (arms: Arms): arms is MastiffArms =>
  arms === 'machine' || arms === 'repeater' || arms === 'siege' || arms === 'salvo';
/** The supplies on a rack, and how many it came with. */
export type Supplies = readonly [left: number, all: number];
/** A seat of one. In a Meerkat or Mastiff the driver has the gun too. */
export type Chair = 'wheel' | 'gun' | 'left' | 'right';

export interface RoamState {
  readonly arms: Arms;
  /** What is left on its rack, of what it came with. */
  readonly supplies?: Supplies;
  /** The commander who called it, by their seat in the Company. */
  readonly by: number;
  /** The seats somebody is in: 1 at the wheel, 2 at the gun, 4 behind on the left and 8 on the right. */
  readonly crew: number;
  /** How beaten its front, right, rear and left are, 0 to 1, and how dirty all of it is. */
  readonly sides: readonly [front: number, right: number, rear: number, left: number];
  readonly dirt: number;
  /** Only present on recordings made before seated repairs were retired. */
  readonly service?: number;
  /** The side last struck, and the seconds it still shows. */
  readonly side: number;
  readonly shows: number;
  /** The share of its wheels on the ground. */
  readonly contact: number;
  /** Grounded wheels, one bit per spring. Older recordings have only the contact fraction. */
  readonly down?: number;
  /** Longitudinal and lateral acceleration loading the suspension, in m/s². */
  readonly felt?: readonly [ahead: number, right: number];
  /** How far each wheel is up into the hull from where it rests, metres: front to rear, left before right. */
  readonly springs: readonly number[];
  /** How the ground under it climbs, ahead and to its right. */
  readonly grade: readonly [along: number, across: number];
  readonly rough: number;
  /** How fast its turret turns, radians a second. */
  readonly traverse: number;
  /** Its handbrake is on, a belt is held, or the Mastiff is sprinting. */
  readonly hand: boolean;
  /** The Mastiff's legs are locked and its gun receives the accuracy bonus. */
  readonly braced?: boolean;
  /** A Mastiff compressing its legs before ignition, from 0 to 1. */
  readonly windup?: number;
  /** Seconds until the booster is ready again. */
  readonly jet?: number;
  /** Vertical speed in metres per second, positive climbing. */
  readonly vy?: number;
  /** How much faster than its hull a Mastiff's legs still go since a blow, metres a second ahead and to its right. */
  readonly legs?: readonly [ahead: number, side: number];
  /** Touchdown impulse, fading to 0 in half a second from how hard it came down, 1 at the most. */
  readonly impact?: number;
  /** What is left of that half second, from 1 to 0, however hard it came down. */
  readonly settle?: number;
  /** How far it had walked as it last came down, on the count of `left`. */
  readonly trod?: number;
  readonly tumbles: boolean;
  /** It has come to rest off its wheels. */
  readonly tipped: boolean;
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
  readonly wheel?: number;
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
  /** [0, 0, eye height above hull origin, 0] for a field optic. The chase and older rooms send the boom
   *  length, lateral offset, height, angle below the look and optional downward angle. */
  readonly boom: readonly [arm: number, side: number, high: number, tip: number, down?: number];
  /** How far down and up the gun looks. */
  readonly tilt: readonly [down: number, up: number];
  /** How far the camera has closed to the sights, 0 to 1. */
  readonly close: number;
  readonly target: Place;
  /** The one the crosshair is on. */
  readonly marked: number | null;
  /** The rounds its gun has left, of how many it came with. The chase's own never runs out. */
  readonly rounds?: readonly [left: number, all: number];
  /** Called gun prediction or the crewed gun's first obstruction. */
  readonly falls?: Place;
}

/** The player's seat in a vehicle that was called down. */
interface SeatState {
  readonly chair: Chair;
  /** Seconds its driver has asked it to go and it has not. */
  readonly stuck: number;
}
/** The seat of whoever has its gun, and where a round fired now would come down. */
export type GunSeatState = SeatState & SightsState;
/** The seat of whoever only drives or rides, and how far round the vehicle their view is turned. */
export type RideSeatState = SeatState & Pick<SightsState, 'tilt'> & { readonly orbit: number };

export type RideState = { readonly id: number } & (SightsState | GunSeatState | RideSeatState);

/** What Use does beside a called vehicle or in one, held for how long of how long. Beside one, whether its other seats
 *  are free. */
export type HatchState = Readonly<{ id: number; held: number; seconds: number }> &
  ({ readonly does: 'out' } | ({ readonly does: Chair } & Readonly<Record<'gun' | 'left' | 'right', boolean>>));

/** A round from a Meerkat or Mastiff in the air. */
export interface RoundState {
  /** Firing hull. Older snapshots and scripted chase shells may omit it. */
  readonly car?: number;
  readonly id: number;
  readonly arms: Arms;
  readonly at: Place;
  /** Metres a second. */
  readonly speed: Place;
  readonly born: number;
}
/** A vehicle on its way down to whoever called it, since when. */
export interface DropState extends Pick<VehicleState, 'frame' | 'x' | 'y' | 'z' | 'yaw'> {
  readonly arms: Arms;
  readonly supplies?: Supplies;
  readonly at: number;
}

/** A tank's shell in the air. */
export interface ShellState {
  /** Firing hull. Older snapshots and scripted chase shells may omit it. */
  readonly car?: number;
  /** Indirect fire rises this far above the straight path, at mid-flight. */
  readonly rise?: number;
  readonly side?: Side;
  readonly from: Place;
  readonly to: Place;
  readonly born: number;
  readonly lands: number;
}

/** A chase down a road, fought from the turret of the vehicle `ride`. */
export interface PursuitState extends SightsState {
  readonly omen?: number;
  readonly landing?: number | null;
  readonly repairing?: boolean;
  readonly hazards?: readonly {
    readonly kind: 'cargo' | 'support';
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly broken: number | null;
  }[];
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
  /** Suspension and wear on the army's chassis. The player takes both controls together. */
  readonly gear?: RoamState;
  readonly post?: number | null;
  /** Friendly driver diverting to support a contact. */
  readonly support?: readonly [number, number];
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
  readonly falls: readonly (Pick<VehicleState, 'frame' | 'x' | 'z' | 'yaw' | 'arms' | 'supplies'> & {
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
  /** The player's place in a vehicle: at the wheel and gun of an army vehicle, or in any seat of one called down. */
  readonly ride?: RideState;
  /** The pads of whoever of the squad is in a vehicle that was called down. */
  readonly seated?: readonly number[];
  readonly hatch?: HatchState;
  /** The rack of supplies the player stands at and has a use for, by its vehicle, and what is left on it. */
  readonly tail?: { readonly id: number; readonly left: number };
  readonly falls?: readonly DropState[];
  readonly rounds?: readonly RoundState[];
}
