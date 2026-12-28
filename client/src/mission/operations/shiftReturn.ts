// The two flights overlap exactly. Test the height of the boots as well as the
// footprint to choose a descent. Ground guidance must never borrow the upper bridge.
import { deck, type Room, type ExpeditionPlan } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { gallery, stepHeight, shaftTop } from './shiftGalleries.ts';
import type { XZ } from './land.ts';
import type { Way } from './ways.ts';

type Traveller = XZ & { motion?: { height: number } };
export function aboveCourt(plan: ExpeditionPlan, room: Room, from: Traveller) {
  return (
    room.form === 'court' &&
    from.motion !== undefined &&
    Math.abs(from.x - room.x) < room.w / 2 &&
    Math.abs(from.z - room.z) < room.d / 2 &&
    (from.motion.height > deck + elevation(plan, room.z) + 0.26 ||
      (Math.abs(from.x - room.x) > 3 && Math.abs(from.z - room.z) > 3))
  );
}

export function descend(plan: ExpeditionPlan, room: Room, from: Traveller): Way | undefined {
  if (room.form !== 'court') return;
  const { approach, bottom, car } = gallery(room, plan);
  const u = from.x - room.x,
    v = (from.z - room.z) * approach;
  const x = Math.abs(u),
    sign = u < 0 ? -1 : 1;
  const path: Way = [];
  const turn = (a: number, b: number) => path.push([room.x + a, room.z + b * approach]);
  const y = (from.motion?.height ?? 0) - deck - elevation(plan, room.z);
  // Check the actual floor of the car. A soldier behind the skirt can be
  // less than half a metre from its edge and still need a way around it.
  const aboard = Math.abs(u - car.u) <= car.w / 2 + 0.21 && Math.abs(from.z - room.z - car.v) <= car.d / 2 + 0.21;
  if (aboard && y < shaftTop - 0.26) {
    turn(u, 0);
    return path;
  }
  if (y <= 0.26) {
    // The last tread lies inside the floor height tolerance. Finish the
    // flight before routing through the space under the landing.
    if (v > 8 && v <= 8.68 && x >= 5.34 && x < 8.25) {
      turn(u, 9.46);
      turn(0, 9.46);
      return path;
    }
    return;
  }
  if (x > 12 || v > 10.91 || v < -7.82) return;
  const high = y > stepHeight + 0.31;
  // A soldier already on the return aisle should never be sent back to its foot.
  const returning = !high && v >= 3.66 && (x < 5.5 || v > 8.35);
  const descending = v > 3.69 && x >= 5.5 && !returning;
  if (v < 1.29) {
    const lane = bottom === high ? sign * 6.6 : 0;
    if (v < -6.15) turn(u, -5.61);
    if (v < -4.01 && Math.abs(u - lane) > 0.54) turn(lane, -5.61);
    turn(lane, 2.56);
  }
  const rail = sign * 6.8,
    aisle = sign * 4.4;
  if (high) {
    if (!descending && (v < 1.29 || Math.abs(u - rail) > 0.42)) turn(rail, 2.56);
    turn(rail, 9.46);
  }
  if (high || returning) {
    if (high || (v > 8.35 && Math.abs(u - aisle) > 0.48)) turn(aisle, 9.46);
    turn(aisle, 2.56);
  }
  if (high || returning || (!descending && (v < 1.29 || Math.abs(u - rail) > 0.42))) turn(rail, 2.56);
  turn(rail, 9.46);
  turn(0, 9.46);
  return path;
}
