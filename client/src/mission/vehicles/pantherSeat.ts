// The Panther seats are measured on the v13 cabin. The driver looks through the wheel rig's
// projection. Turning their head changes the rays through that plane, never the grip.
import type { Chair, VehicleState } from '../../rules/vehicles.ts';
import { bank, compose, move, tilt, turn } from '../field/pantherRig.ts';
import type { Camera, Point } from '../render/g.ts';
import { WIDE, zoom } from '../render/geometry.ts';

export const SEATS: readonly (readonly [chair: Chair, hips: Point])[] = [
  ['wheel', [-0.505, 1.04, -0.34]],
  ['gun', [0.505, 1.04, -0.34]],
  ['left', [-0.505, 1.04, 0.652]],
  ['right', [0.505, 1.04, 0.652]],
];

export const DRIVER = { seat: [-0.505, 1.768, -0.332] as Point, pitch: -0.2725816030710086, focal: 2.16 };
/** The centre of the new wheel sheets uses the same projection as the survey. The extra
 * rows follow the wrist past the standard picture when the player looks down. */
export const GRIP_CELL = { w: 192, h: 144 };

type Look = Pick<Camera, 'yaw' | 'pitch'>;
const limit = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

function seated(car: VehicleState, seat: Point, yaw: number, pitch: number, fov: number): Camera {
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll))),
    [x, y, z] = move(body, seat, [car.x, car.y, car.z]),
    view = compose(body, compose(turn(yaw), tilt(pitch))),
    [a, b, c] = view[2];
  return {
    x,
    y,
    z,
    yaw: Math.atan2(-a, c),
    pitch: Math.asin(limit(-b, -1, 1)),
    roll: Math.atan2(-view[0][1], view[1][1]),
    fov,
    sheltered: true,
  };
}

/** The preserved survey lenses, with and without its packed wheel. */
export function cockpitView(car: VehicleState, look: Look, grip = false): Camera {
  const yaw = look.yaw - car.yaw;
  return seated(
    car,
    grip ? DRIVER.seat : [-0.505, 1.76, -0.42],
    limit(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -1.38, 1.38),
    limit(look.pitch + (grip ? 0.235 + DRIVER.pitch : 0.12), grip ? DRIVER.pitch : -0.69, 0.25),
    grip ? 2 * Math.atan(1 / DRIVER.focal) : 1.33,
  );
}

// The bottom two corners of the baked sheet, in the hull's axes. Even when
// the head is turned, the ends of the wrists must stay below the screen.
const lower = move(tilt(DRIVER.pitch), [96 / (54 * DRIVER.focal), (54 - GRIP_CELL.h + 8) / (54 * DRIVER.focal), -1]);
function below(yaw: number) {
  const depth = Math.abs(Math.sin(yaw)) * lower[0] - Math.cos(yaw) * lower[2];
  return Math.atan2(-lower[1], depth) - 0.03;
}

// vehicle/seats.rs supplies an asymmetric interval around its entry pitch.
// Match slopes at rest and keep a positive slope at both ends so reversing
// the stick always moves the head on the first tick.
export const PAN = { low: -1.14, rest: -0.235, high: -0.035 };
function nod(input: number, down: number) {
  const lower = input < PAN.rest;
  const span = lower ? PAN.low - PAN.rest : PAN.high - PAN.rest;
  const range = lower ? -down : 0.2;
  const part = limit((input - PAN.rest) / span, 0, 1);
  const slope = (1.3 * down) / (PAN.rest - PAN.low);
  return part * (range + (slope * span - range) * (1 - part) ** 2);
}

/** The room enters a seat looking 0.235 radians down. Keep the road in the upper
 * half of the windscreen and leave the driver room to lower their gaze onto the dash. */
export function pantherSeat(car: VehicleState, look: Look, chair: Chair, back = false, aspect = WIDE): Camera {
  const wheel = chair === 'wheel';
  const hips = SEATS.find(([id]) => id === chair)![1];
  // Each headrest blocks the next rider's sightline at the hips' X. A rear
  // rider looks just past it. Looking behind, lean into the centre aisle.
  const side = Math.sign(hips[0]);
  const start: Point = wheel ? DRIVER.seat : [side * (chair === 'gun' ? 0.45 : 0.218), 1.817, hips[2] - 0.092];
  // Room input wraps freely through ±π. A fixed clamp would jump from the
  // right window to the left. Start leaning after the wheel is out of view.
  const yaw = look.yaw - car.yaw;
  const orbital = back ? Math.PI : Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const off = limit((Math.abs(orbital) - 2.12) / 0.83, 0, 1);
  const lean = off * off * (3 - 2 * off);
  const seat: Point = [
    start[0] + lean * (side * 0.13 - start[0]),
    start[1] + lean * (1.817 - start[1]),
    start[2] + lean * (hips[2] - 0.045 - start[2]),
  ];
  if (back) return seated(car, seat, Math.PI, 0, 1.19);
  if (!wheel) return seated(car, seat, orbital, nod(look.pitch, 0.236) - 0.094, 1.19);
  // When looking down and to the side, the nearest wrist is low in the
  // picture. Narrow the lens gradually instead of cutting off head travel.
  const clearance = below(orbital) - 0.155;
  const down = Math.min(0.236, clearance - 0.41);
  const pitch = nod(look.pitch, down);
  const gaze = Math.max(0, -pitch / down);
  const half = 0.5 - Math.max(0, 0.5 + down - clearance) * gaze ** 2 * (2 - gaze);
  // Keep the vertical field stable on a tablet, where the world projection
  // would otherwise expose the lower edge of the instrument and hand art.
  const fov = 2 * Math.atan(Math.tan(half) * zoom(aspect, 1)[1]);
  return seated(car, seat, orbital, pitch - 0.155, fov);
}
