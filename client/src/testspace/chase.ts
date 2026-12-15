// The testspace's camera, chasing the craft from behind and a little above: 30 m behind, looking down the forge's
// elevation at the craft's middle, so the ship shows at the forge's pixels a metre and is drawn as baked, until the
// panel stands it nearer or farther, higher or lower. Its turn follows the craft's every way, easing after it, so a
// turn shows the ship turned off the camera's way at one of the forge's views; its place keeps the distance but trails
// the craft's moves across the view a little, so a strafe or a lift shows, but never its moves along the nose, so a
// boost holds the ship still on the view. A boost widens the view, the camera nearing the ship as much, so the ship
// keeps its size while the space ahead deepens; as it kicks in, a punch: the camera falls back, the view widens more.
// The world is the flight's: x east, y north, z up.
import { BOOST, CRUISE } from '../../../generated/messages/ts/flightLayout.ts';
import { type Camera, CAMERA_REACH } from '../platform/testspace.ts';

export type Vec3 = readonly [number, number, number];
/** A turn as a unit quaternion (w, x, y, z), carrying a body's axes onto the world's: +X right, +Y nose, +Z top. */
export type Quat = readonly [number, number, number, number];

/** How far behind the craft's middle the camera stands, metres, along its look, until the panel moves it: there the
 *  ship shows at the forge's pixels a metre. */
export const DISTANCE = 30;
/** How fast the camera's turn closes on the craft's, a share each second: the lag a steady turn shows stays well
 *  inside the forge's views (the fastest pitch, 1.7 radians a second, lags 8°). */
const TURN_EASE = 12;
/** How fast the camera's place closes on the craft's across the view, a share each second, and the most it trails,
 *  metres. */
const PLACE_EASE = 4;
const MOST_TRAIL = 3;
/** How far down the view the craft's middle shows, a share of its height: the space ahead it flies into above it. */
const SHIP_DOWN = 0.62;
/** At the boost's cap the lens's focal and the camera's distance both shrink by this share. */
const WIDEN = 0.3;
/** The camera's sense of the craft's speed over the cruise's cap: a quick one, smoothing the ticks' steps, and a slow
 *  one, each closing on it a share each second. The quick one sets how far the view widens; while it runs ahead of
 *  the slow one, as a boost kicks in, the camera falls back this many seconds of the gap, metres, at most the most. */
const QUICK = 20;
const SLOW = 2.5;
const FALL_BACK = 0.12;
const MOST_FALL = 8;
/** As the camera falls back the view widens past the boost's by this share of the lens for each metre a second of the
 *  gap, at most the most: the punch of a boost kicking in. */
const KICK = 0.0025;
const MOST_KICK = 0.12;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (from: Vec3, share: number, way: Vec3): Vec3 => [
  from[0] + share * way[0],
  from[1] + share * way[1],
  from[2] + share * way[2],
];

/** `way` turned by `turn`. */
export function rotate(turn: Quat, way: Vec3): Vec3 {
  const [w, x, y, z] = turn;
  const cross = [2 * (y * way[2] - z * way[1]), 2 * (z * way[0] - x * way[2]), 2 * (x * way[1] - y * way[0])] as const;
  return [
    way[0] + w * cross[0] + y * cross[2] - z * cross[1],
    way[1] + w * cross[1] + z * cross[0] - x * cross[2],
    way[2] + w * cross[2] + x * cross[1] - y * cross[0],
  ];
}

/** The turn `first` then the turn `then`, about the axes `first` leaves. */
function product(first: Quat, then: Quat): Quat {
  const [w, x, y, z] = first;
  return [
    w * then[0] - x * then[1] - y * then[2] - z * then[3],
    w * then[1] + x * then[0] + y * then[3] - z * then[2],
    w * then[2] - x * then[3] + y * then[0] + z * then[1],
    w * then[3] + x * then[2] - y * then[1] + z * then[0],
  ];
}

/** The turn after spinning at `rates` about its own axes (radians a second, right-handed) for `seconds`, as the
 *  flight turns a craft (crates/flight/src/frame.rs `spun`). */
export function spun(turn: Quat, rates: Vec3, seconds: number): Quat {
  const speed = Math.hypot(...rates);
  const along = speed > 0 ? Math.sin((speed * seconds) / 2) / speed : 0;
  const step = product(turn, [Math.cos((speed * seconds) / 2), rates[0] * along, rates[1] * along, rates[2] * along]);
  const size = Math.hypot(...step);
  return step.map((part) => part / size) as unknown as Quat;
}

/** The turn `from` undone, then `turn`: `turn` as seen from `from`'s axes. */
export const relative = (from: Quat, turn: Quat): Quat => product([from[0], -from[1], -from[2], -from[3]], turn);

/** `share` of the way from turn `from` to `to`, the short way round. */
export function eased(from: Quat, to: Quat, share: number): Quat {
  const sign = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3] < 0 ? -1 : 1;
  const mixed = from.map((part, index) => part + ((to[index] ?? 0) * sign - part) * share);
  const size = Math.hypot(...mixed) || 1;
  return mixed.map((part) => part / size) as unknown as Quat;
}

/** A turn `turn` seen from a camera turned `camera`, as the forge's grid names it, degrees: nose right, nose up, right
 *  wing down (tools/forge/shipstage.py `turned`). */
export function viewTurn(camera: Quat, turn: Quat): { yaw: number; pitch: number; roll: number } {
  const seen = relative(camera, turn);
  const [nose, right, top] = [rotate(seen, [0, 1, 0]), rotate(seen, [1, 0, 0]), rotate(seen, [0, 0, 1])];
  const degrees = 180 / Math.PI;
  return {
    yaw: Math.atan2(nose[0], nose[1]) * degrees,
    pitch: Math.asin(Math.max(-1, Math.min(1, nose[2]))) * degrees,
    roll: Math.atan2(-right[2], top[2]) * degrees,
  };
}

/** A point on the view: its pixel and its depth along the look, metres (not positive: behind the eye). */
export interface OnView {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

export class Chase {
  /** The camera's turn: its level look along its +Y, its right +X, its top +Z. */
  turn: Quat;
  /** The point the camera looks at: the craft's middle, trailed across the view. */
  private focus: Vec3 | null = null;
  private eye: Vec3 = [0, 0, 0];
  private ways: { right: Vec3; up: Vec3; look: Vec3 } = { right: [1, 0, 0], up: [0, 0, 1], look: [0, 1, 0] };
  private readonly focal: number;
  /** The focal as the boost has widened the view, and how far it has, 0 to 1. */
  private lens: number;
  widened = 0;
  private quick = CRUISE;
  private slow = CRUISE;
  /** How far the forge looked down at the ship, and how far the camera does, radians; and how far behind it stands. */
  private readonly baked: number;
  private down: number;
  private distance = DISTANCE;
  private middle: readonly [number, number] = [0, 0];

  /** A camera looking down `elevation` degrees at a ship drawn `pxPerM` pixels a metre at its middle, starting
   *  square behind a craft turned `turn`. */
  constructor(elevation: number, pxPerM: number, turn: Quat) {
    this.baked = this.down = (elevation * Math.PI) / 180;
    this.focal = this.lens = pxPerM * DISTANCE;
    this.turn = turn;
  }

  /** Stands the camera where `camera` says, each within the panel's reach; a number that is none changes nothing. */
  place(camera: Camera): void {
    const within = (value: number, least: number, most: number, now: number) =>
      Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : now;
    const spare = (CAMERA_REACH.height * Math.PI) / 180;
    this.distance = within(camera.distance, ...CAMERA_REACH.distance, this.distance);
    this.down = within((camera.height * Math.PI) / 180, this.baked - spare, this.baked + spare, this.down);
  }

  /** The camera's turn as the forge's would be to see the ship as this one does, looking down the forge's elevation:
   *  the turn the ship's view is picked by. Looking down more is the forge's camera tipped nose down as much. */
  forgeTurn(): Quat {
    return spun(this.turn, [this.baked - this.down, 0, 0], 1);
  }

  /** Eases after the craft at `place` turned `turn` for `seconds`, for a view `width` by `height` pixels, widening
   *  and falling back by its `speed`, metres a second, past the cruise's cap. */
  follow(place: Vec3, turn: Quat, seconds: number, width: number, height: number, speed = 0): void {
    this.turn = eased(this.turn, turn, 1 - Math.exp(-TURN_EASE * Math.max(0, seconds)));
    const over = Math.max(CRUISE, speed);
    this.quick = over + (this.quick - over) * Math.exp(-QUICK * Math.max(0, seconds));
    this.slow = over + (this.slow - over) * Math.exp(-SLOW * Math.max(0, seconds));
    this.widened = Math.min(1, (this.quick - CRUISE) / (BOOST - CRUISE));
    const narrow = 1 - WIDEN * this.widened;
    const gap = Math.max(0, this.quick - this.slow);
    this.lens = this.focal * narrow * (1 - Math.min(MOST_KICK, gap * KICK));
    const fall = Math.min(MOST_FALL, gap * FALL_BACK);
    const [right, top, level] = [
      rotate(this.turn, [1, 0, 0]),
      rotate(this.turn, [0, 0, 1]),
      rotate(this.turn, [0, 1, 0]),
    ];
    const [cos, sin] = [Math.cos(this.down), Math.sin(this.down)];
    const look = along([level[0] * cos, level[1] * cos, level[2] * cos], -sin, top);
    const up = along([top[0] * cos, top[1] * cos, top[2] * cos], sin, level);
    const keep = Math.exp(-PLACE_EASE * Math.max(0, seconds));
    const moved: Vec3 = this.focus
      ? [this.focus[0] - place[0], this.focus[1] - place[1], this.focus[2] - place[2]]
      : [0, 0, 0];
    // The craft's move along its nose is taken out along the look, so what trails is only what crosses the view.
    const nose = rotate(turn, [0, 1, 0]);
    const off = along(moved, -dot(moved, look) / dot(nose, look), nose);
    const across = (way: Vec3) => Math.max(-MOST_TRAIL, Math.min(MOST_TRAIL, dot(off, way) * keep));
    this.focus = along(along(place, across(right), right), across(up), up);
    this.eye = along(this.focus, -(this.distance * narrow + fall), look);
    this.ways = { right, up, look };
    this.middle = [width / 2, height * SHIP_DOWN];
  }

  /** A point of the world on the view. */
  seen(point: Vec3): OnView {
    return this.onView([point[0] - this.eye[0], point[1] - this.eye[1], point[2] - this.eye[2]]);
  }

  /** A way off to the stars on the view, as if infinitely far. */
  toward(way: Vec3): OnView {
    return this.onView(way);
  }

  /** The pixels a metre spans at `depth` metres. */
  scaleAt(depth: number): number {
    return this.lens / Math.max(depth, 1e-3);
  }

  private onView(from: Vec3): OnView {
    const depth = dot(from, this.ways.look);
    const k = this.lens / Math.max(Math.abs(depth), 1e-6);
    return {
      x: this.middle[0] + dot(from, this.ways.right) * k,
      y: this.middle[1] - dot(from, this.ways.up) * k,
      depth,
    };
  }
}
