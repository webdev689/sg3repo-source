import { brakeSeconds, pantherLine, siegeSpan } from '../../platform/panthers.ts';
import { roadZ } from './ground.ts';
import { atan2, cl, cos, hypot, max, min, mix, PI, sin, sm } from './kit.ts';

export type Lane = (typeof pantherLine)[number];
const halfBase = 1.7,
  halfTrack = 1.12;
export const tyreRadius = 0.635;
export const hubs = [
  ['fl', -halfTrack, -halfBase],
  ['fr', halfTrack, -halfBase],
  ['rl', -halfTrack, halfBase],
  ['rr', halfTrack, halfBase],
] as const;

// The same turn radius as the driveline, resolved across the axle as the wheel probes do in springs.rs.
export function frontLock(turn: number, across: number) {
  const rack = Math.tan(turn);
  return atan2(rack, 1 - (across * rack) / (2 * halfBase));
}

// Parameterize the centre of the rear axle by distance, not time. A cubic
// heading brings the steering smoothly off centre and back onto the stop.
// The integrated path ends on the room's exact, immovable strike point.
const segments = 160;
function buildTurn(lane: Lane) {
  const side = lane.x > 0 ? -1 : 1;
  const road = roadZ + side * 1.92;
  const sweep = lane.x === 0 ? 1.04 : lane.x < 0 ? 0.76 : 0.94;
  const angle = (u: number) => sweep * sm(u);
  let rise = 0;
  for (let i = 0; i < segments; i++) rise += sin(angle((i + 0.5) / segments));
  const step = (lane.z - road - halfBase * sin(sweep)) / rise;
  const length = step * segments;
  const ahead = new Float64Array(segments + 1);
  const down = new Float64Array(segments + 1);
  const travels = hubs.map(() => new Float64Array(segments + 1));
  for (let i = segments - 1; i >= 0; i--) {
    const theta = angle((i + 0.5) / segments);
    ahead[i] = ahead[i + 1]! + step * cos(theta);
    down[i] = down[i + 1]! + step * sin(theta);
    const delta = side * (angle((i + 1) / segments) - angle(i / segments));
    for (const [n, [, u, w]] of hubs.entries()) {
      const track = travels[n]!;
      track[i] = track[i + 1]! + hypot(step - u * delta, (halfBase - w) * delta);
    }
  }
  return { length, ahead, down, sweep, side, travels, road };
}

const ramps = pantherLine.map(buildTurn);

function sample(values: Float64Array, u: number) {
  const k = u * segments;
  const i = min(segments - 1, Math.floor(k));
  return mix(values[i]!, values[i + 1]!, k - i);
}

export function onRoute(lane: Lane, remaining: number) {
  const path = ramps[pantherLine.findIndex((a) => a.slot === lane.slot)]!;
  const { length, sweep, side } = path;
  const straight = max(0, remaining - length);
  const u = cl(1 - remaining / length);
  const angle = sweep * sm(u);
  const yaw = side * (PI / 2 + angle);
  const x = lane.x - side * (straight + sample(path.ahead, u) + halfBase * (cos(sweep) - cos(angle)));
  const z = u === 0 ? path.road : lane.z - sample(path.down, u) - halfBase * (sin(sweep) - sin(angle));
  const curvature = (side * 6 * u * (1 - u) * sweep) / length;
  return { x, z, yaw, curvature, u, path, straight };
}

type Route = ReturnType<typeof onRoute>;
/** Both steering and spin follow the arc of this hub, including the inside
 * front tyre, which has the tightest steering angle. */
export function wheel(path: Route, index: number) {
  const [, u, w] = hubs[index]!;
  const steer = atan2((halfBase - w) * path.curvature, 1 - u * path.curvature);
  const travel = path.straight + sample(path.path.travels[index]!, path.u);
  const x = path.x + u * cos(path.yaw) - w * sin(path.yaw);
  const z = path.z + u * sin(path.yaw) + w * cos(path.yaw);
  return { x, z, steer, travel };
}

// The integrated cubic brake profile reaches zero velocity with no snap.
export function approach(lane: Lane, time: number) {
  const t = time - lane.stop;
  const speed = lane.x === 0 ? 10.7 : 11.2;
  const brake = brakeSeconds;
  const q = cl(1 + t / brake);
  const remaining = speed * (max(0, -t - brake) + brake * (0.5 - q + q * q * q - 0.5 * q ** 4));
  const path = onRoute(lane, remaining);
  const moving = 1 - sm(q);
  const banking = cl(Math.abs(path.curvature) * 10) * moving * moving;
  const braking = 4 * q * (1 - q);
  return { ...path, remaining, braking, moving, banking };
}

export function assaultPose(lane: Lane, time: number) {
  const a = approach(lane, time);
  const { x, z, yaw, moving, banking, braking } = a;
  const side = lane.x > 0 ? -1 : 1;
  const t = time - lane.stop;
  const age = time - (siegeSpan + lane.hit);
  const settle = max(0, t);
  // Front left on the point vehicle, right rear on the west flank,
  // and a glancing hit across the right front of the east flank.
  const damageSide = lane.x === 0 ? 1 : -1;
  const rake = lane.x < 0 ? -1 : 1;
  const snap = max(0, age);
  const recoil = sin(min(PI, snap * 8)) * Math.exp(-snap * 2);
  const lean = sm(snap / 0.6);
  const suspension = sin(settle * 14) * Math.exp(-settle * 5);
  const y =
    0.018 +
    moving * 0.014 * sin(a.remaining * 1.6) -
    0.032 * braking +
    0.019 * suspension +
    0.28 * recoil -
    (lane.x > 0 ? 0.09 : 0.126) * lean;
  const pitch =
    -0.058 * braking +
    0.027 * suspension +
    0.004 * moving * cos(a.remaining * 1.2) +
    rake * (0.113 * recoil - 0.033 * lean);
  const roll =
    side * (0.058 * banking + 0.008 * moving * sin(a.remaining * 0.82)) +
    damageSide * (0.176 * recoil + (lane.x < 0 ? 0.078 : 0.057) * lean);
  // From travel lock to a staggered sweep across the relay. Keep the
  // muzzle above the field fence. No simulated shots or player damage.
  const lock = sm((t + 1.19) / 2.38);
  const gunYaw = (side * PI + atan2(x, -101 - z) - yaw) * lock + side * 0.074 * sin(lock * PI * 2);
  const gunPitch = 0.118 - 0.142 * lock;
  const damage = sm(snap / 0.81);
  const tornYaw = gunYaw + damage * (lane.x === 0 ? 1.04 : lane.x > 0 ? -0.77 : 1.66);
  const tornPitch = gunPitch + damage * (lane.x === 0 ? 0.58 : lane.x < 0 ? 0.23 : -0.113);
  return { ...a, age, y, pitch, roll, gunYaw: tornYaw, gunPitch: tornPitch, damage };
}
