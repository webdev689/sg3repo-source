export type V = [number, number, number];
export type Pose = [number, number, number, number, number, number];
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function fade(a: number, b: number, t: number) {
  const phase = clamp((t - a) / (b - a));
  return phase * phase * (3 - 2 * phase);
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const plus = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scaled = (a: V, scalar: number): V => [a[0] * scalar, a[1] * scalar, a[2] * scalar];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const diff = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export function basis(yaw: number, pitch: number, bank = 0): [V, V, V] {
  const yawCos = Math.cos(yaw),
    yawSin = Math.sin(yaw),
    pitchCos = Math.cos(pitch),
    pitchSin = Math.sin(pitch),
    bankCos = Math.cos(bank),
    bankSin = Math.sin(bank);
  const x: V = [yawCos, 0, -yawSin],
    y: V = [yawSin * pitchSin, pitchCos, yawCos * pitchSin];
  return [
    plus(scaled(x, bankCos), scaled(y, bankSin)),
    plus(scaled(x, -bankSin), scaled(y, bankCos)),
    [yawSin * pitchCos, -pitchSin, yawCos * pitchCos],
  ];
}
/** The commander in transit is a depth-tested actor with a separate reconstruction front. */
export interface ArrivalFigure {
  readonly at: V;
  readonly portrait: OffscreenCanvas;
  readonly formed: number;
  readonly energy: number;
}
export interface View {
  figure?: ArrivalFigure;
  blink?: number;
  eye: V;
  right: V;
  up: V;
  front: V;
  fov: number;
  hull: Pose | null;
  shuttle: Pose | null;
}
export function lens(
  eye: V,
  yaw: number,
  pitch: number,
  bank: number,
  fov: number,
  hull: Pose | null = null,
  shuttle: Pose | null = null,
): View {
  const [right, up, z] = basis(-yaw, pitch, bank);
  return { eye, right, up, front: scaled(z, -1), fov, hull, shuttle };
}
export function approach(t: number, steady = false): View {
  const shake = steady ? 0 : 1;
  if (t < 12) {
    // The carrier flies straight toward +Z with its nose along local -X.
    // Cross its port beam in one continuous tracking shot. Raum stays fixed
    // in world space, behind the opening camera and beyond the drives at the cut.
    const shear = 1 - Math.pow(1 - clamp((t - 2.12) / 0.5), 3);
    const sweep = fade(3.15, 10.13, t);
    const angle = 2.49 * sweep + 0.055 * fade(9.25, 12, t);
    const distance = 440 - 137 * fade(2.4, 5.25, t) + 156 * fade(4.9, 10.6, t) + 28 * fade(9, 12, t);
    const lift = 13 - 38 * fade(3.15, 6.16, t) + 59 * fade(6.25, 11.9, t);
    const travel = (t - 2.5) * 39;
    const kick = shake * Math.exp(-Math.abs(t - 2.53) * 6);
    const hull: Pose = [0, 0, travel - 2750 * (1 - shear), Math.PI / 2, 0, -0.012];
    const eye: V = [-Math.sin(angle) * distance, lift, travel + Math.cos(angle) * distance];
    return lens(
      eye,
      angle + 0.136 * fade(3.78, 5.25, t) * (1 - fade(5.35, 6.96, t)) + 0.167 * fade(7.38, 10.35, t),
      -Math.atan2(lift, distance) + 0.012 * kick * Math.cos(t * 45) - 0.023 * sweep,
      shake * (0.012 * kick - 0.054 * Math.sin(Math.PI * sweep)),
      0.732 - 0.082 * fade(7.1, 12, t),
      t < 2.12 ? null : hull,
    );
  }
  return t < 21 ? release(t, shake) : descent(t, shake);
}

// Integral of a smoothstep from rest to unit speed. Combining turns this way
// keeps position, velocity and acceleration continuous, including at camera lock.
function ramp(dt: number, span: number) {
  if (dt >= 0.5 * span) return dt;
  const x = Math.max(0, 0.5 + dt / span);
  return span * x ** 3 * (1 - 0.5 * x);
}

// Camera boom around the moving vehicle. Lens offsets give the pilot lead room,
// then leave the channel in view independently of the shuttle heading.
function follow(
  ship: Pose,
  bearing: number,
  elevation: number,
  range: number,
  pan: number,
  tilt: number,
  bank: number,
  fov: number,
  hull: Pose | null,
): View {
  const back = basis(-bearing, elevation)[2];
  const eye = plus([ship[0], ship[1], ship[2]], scaled(back, range));
  return lens(eye, bearing + pan, elevation + tilt, bank, fov, hull, ship);
}

function release(t: number, shake: number) {
  // Carrier-relative coordinates. Fall clear of the keel before throttling up.
  // Two seconds of thrust on the outward heading buy room for the bank.
  const drop = ramp(t - 12.8, 1.3),
    thrust = ramp(t - 14, 1.4);
  const dip = fade(14.8, 19.7, t);
  const ship: Pose = [
    -7 + 16 * thrust - 14 * ramp(t - 17, 4),
    -6 - 6 * drop - 16 * ramp(t - 17.6, 4),
    -61 - 20 * thrust - 38 * ramp(t - 16, 4),
    -0.53 - 0.145 * fade(12.6, 14.1, t) + 0.64 * fade(14.1, 18.7, t),
    -0.015 - 0.235 * fade(12.3, 13.96, t) + 0.09 * fade(13.96, 15.1, t) - 0.201 * dip,
    0.035 + 0.55 * fade(13.6, 15.65, t) - 0.78 * fade(15.65, 20.9, t),
  ];
  const hull: Pose = [-68, 21, -142, -2.08, 0.025, -0.044];
  const ignition = fade(13.68, 16.3, t);
  return follow(
    ship,
    -0.259 + 0.31 * fade(12, 16.4, t) + 0.043 * dip,
    0.091 - 0.255 * fade(12.3, 15.5, t) - 0.36 * dip,
    65 - 16 * fade(12, 13.87, t) + 28 * ignition + 52 * fade(16.8, 21.7, t),
    0.11 - 0.218 * fade(12.3, 15.65, t) + 0.08 * dip,
    -0.047 + 0.14 * fade(12.2, 14.5, t) - 0.12 * dip,
    shake * (-0.043 + 0.165 * fade(13.7, 16.5, t) - 0.195 * fade(16.5, 21.3, t)),
    0.74 - 0.069 * fade(12, 13.7, t) + 0.13 * ignition - 0.152 * dip,
    hull,
  );
}

// Metres in the same coordinate system as Sol Court. Drag slows the shuttle
// from 880 m/s downrange to 204 m/s, with a second braking burn over the inlet.
// The glideslope steepens as drag builds. Lift arrests the dive under the deck.
function route(t: number): V {
  return [
    54 * ramp(41 - t, 8) - 143 * ramp(36.8 - t, 6) + 63 * ramp(29 - t, 4) - 112 * ramp(24 - t, 5),
    228 +
      210 * ramp(33.3 - t, 7) +
      6 * ramp(40 - t, 7) -
      85 * ramp(24 - t, 4) -
      18 * ramp(t - 46, 3) +
      10 * ramp(t - 50.5, 4),
    4831 - 204 * (t - 32) + 31 * ramp(32 - t, 3) ** 2 + 5.8 * ramp(t - 45, 2) ** 2,
  ];
}
function velocity(t: number): V {
  return scaled(diff(route(t + 0.01), route(t - 0.01)), 50);
}
function course(t: number) {
  const [x, , z] = velocity(t);
  return Math.atan2(x, -z);
}

// Sample the same path for the airframe and material shed by the leading edges.
// A short preview of the turn rolls the wing before the heading changes.
// The nose rides above the velocity vector to present the belly shield to the flow.
export function kestrel(t: number): Pose {
  const [x, y, z] = velocity(t);
  const horizontal = Math.hypot(x, z);
  const turn = (course(t + 1.05) - course(t - 0.35)) / 1.4;
  const bank = -0.79 * Math.atan((horizontal * turn) / 23);
  const incidence = 0.018 + 0.082 * (1 - fade(23.5, 28.8, t)) + 0.045 * fade(29, 32, t) * (1 - fade(32, 36, t));
  return [...route(t), Math.atan2(-x, -z), Math.atan2(y, horizontal) + incidence, bank];
}

function descent(t: number, shake: number) {
  const ship = kestrel(t);
  const turn = fade(22.4, 28.3, t),
    pull = fade(28.9, 33.4, t),
    reveal = fade(31.1, 36.8, t);
  const cross = fade(36.4, 41.7, t),
    settle = fade(41.3, 46.4, t);
  // Track broadside across the limb, sweep in behind, then crane over the
  // hot exhaust for the dive. The horizon returns as the pilot pulls out.
  const bearing = -1.36 + 0.18 * fade(21, 24.6, t) + 1.39 * turn - 0.14 * reveal - 0.27 * cross + 0.2 * settle;
  const elevation =
    -0.055 - 0.09 * fade(21, 24.8, t) - 0.418 * fade(24.5, 29.05, t) + 0.322 * pull + 0.123 * reveal + 0.071 * cross;
  const range = 80 - 29 * fade(21, 24.7, t) + 12 * turn - 15 * fade(28.7, 31, t) + 36 * fade(31, 34.9, t) - 31 * cross;
  const pan = 0.129 - 0.212 * fade(21.7, 26.9, t) - 0.126 * pull - 0.012 * reveal + 0.374 * cross;
  const tilt = -0.006 + 0.015 * fade(21, 23.8, t) + 0.018 * turn + 0.093 * pull - 0.045 * reveal - 0.045 * cross;
  const roll =
    shake *
    (-0.052 +
      0.15 * fade(21, 24, t) -
      0.27 * fade(24.1, 29.2, t) +
      0.216 * pull +
      0.077 * reveal -
      0.212 * cross +
      0.089 * settle);
  const fov = 0.688 + 0.145 * turn + 0.05 * pull - 0.15 * reveal - 0.152 * fade(37.5, 46, t);
  const camera = follow(ship, bearing, elevation, range, pan, tilt, roll, fov, null);
  if (t < 41.25) return camera;
  // Leave the boom. The shuttle drops away while the lens coasts to a stop
  // above the bridge, with no pan or zoom during the last four seconds.
  const blend = fade(41.25, 44.8, t);
  // Ease vertically a little longer so the wing clears the lower matte.
  const eye: V = [
    camera.eye[0] * (1 - blend),
    mix(camera.eye[1], 245, fade(41.25, 46.65, t)),
    mix(camera.eye[2], 2248 + 204 * ramp(45 - t, 4), blend),
  ];
  return lens(eye, (bearing + pan) * (1 - blend), mix(elevation + tilt, -0.032, blend), roll, fov, null, ship);
}
