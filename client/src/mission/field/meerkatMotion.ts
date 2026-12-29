// What each side of a Meerkat is doing on the ground. The room owns the drive, the spring heights and the distance
// each belt has gone. The ground marks and running gear read those same ten stations, left then right from the nose.
import type { VehicleState } from '../../rules/vehicles.ts';
import { atan2, cl, hypot, sm } from './kit.ts';
import { beltPath, gauge, SCALE } from './meerkatGauge.ts';

const { track, stations } = gauge;
/** Wheel index at the planted end of a belt, or -1 if that whole side is clear. A crest may leave
 * just the centre wheel down. Older snapshots without a contact mask still use the end wheels. */
export function beltEnd(down: number | undefined, side: number, front: boolean): number {
  const end = stations.length - 1;
  for (let row = front ? 0 : end; row >= 0 && row <= end; row += front ? 1 : -1) {
    const wheel = 2 * row + (side > 0 ? 1 : 0);
    if (down === undefined || down & (1 << wheel)) return wheel;
  }
  return -1;
}

/** Metres to the lower stop, as in springs.rs. At full droop a shoe bears no weight. */
export const DROOP = 0.14;
export const shoeLoad = (up: number) => cl((DROOP + up) / 0.22);

/** How fast this side crosses the terrain, and how hard the loaded shoes scrub across it (even in a pivot).
 * Belt travel itself is car.left/right, which can differ from this speed while the tread slips. */
export function meerkatBelt(car: Pick<VehicleState, 'speed' | 'slip' | 'yawRate' | 'roam'>, side: number) {
  const { roam, yawRate } = car;
  const speed = car.speed - side * track * SCALE * yawRate;
  if (roam && (roam.tipped || roam.tumbles || roam.contact === 0)) return { speed, load: 0, scrub: 0 };
  let weight = 0;
  let shear = 0;
  for (let row = 0; row < stations.length; row++) {
    const i = 2 * row + (side > 0 ? 1 : 0);
    if (roam?.down !== undefined && !(roam.down & (1 << i))) continue;
    const load = shoeLoad(roam?.springs[i] ?? 0);
    weight += load;
    shear += load * Math.abs(car.slip + stations[row]! * SCALE * yawRate);
  }
  const contact = roam?.down === undefined ? (roam?.contact ?? 1) : 1;
  return { speed, load: (weight * contact) / stations.length, scrub: weight ? cl(shear / (weight * 2.2)) : 0 };
}

/** A fast stroke against the buffer, then the recuperator returns the barrel and eases it into battery.
 * The existing stroke and recovery times are shared with the firing effects. A future shot has not moved yet. */
export function barrelStroke(age: number, runs: number): number {
  if (age <= 0) return 0;
  const back = Math.min(0.05, runs / 3);
  if (age < back) return 1 - (1 - age / back) ** 2;
  const travel = cl((age - back) / runs);
  return 1 - sm(travel * (0.55 + 0.45 * travel));
}

/** The sound of each tread and the rig both take the spacing from the actual closed belt, in field metres. */
export const SHOES = 70;
const corners = beltPath();
const round = [0];
for (const [i, [f, y]] of corners.entries()) {
  const [u, v] = corners[(i + 1) % corners.length]!;
  round.push(round[i]! + hypot(u - f, v - y));
}
const step = round.at(-1)! / SHOES;
export const SHOE_PITCH = step * SCALE;

// Each bend around a road wheel rises with its own hub. Neither the sprocket nor the idler moves with it.
const carrier = corners.map(([f, y]) => {
  if (y > gauge.hub) return -1;
  let at = 0;
  for (let i = 1; i < stations.length; i++) if (Math.abs(f - stations[i]!) < Math.abs(f - stations[at]!)) at = i;
  return at;
});

/** Sample the link centres at fixed pitch along the reference belt. Moving the two endpoints of each span together
 * keeps its shoes tangent to the loaded run, including the ramps at either end. Travel and lifts use model metres. */
export function shoes(far: number, lifts?: readonly number[]): [number, number, number][] {
  const start = ((far % step) + step) % step;
  let i = 0;
  return Array.from({ length: SHOES }, (_, k) => {
    const at = start + k * step;
    while (i < corners.length - 1 && round[i + 1]! < at) i++;
    const next = (i + 1) % corners.length;
    const [f, y] = corners[i]!;
    const [u, v] = corners[next]!;
    const top = y + (lifts?.[carrier[i]!] ?? 0);
    const rise = v + (lifts?.[carrier[next]!] ?? 0) - top;
    const t = (at - round[i]!) / (round[i + 1]! - round[i]!);
    return [f + (u - f) * t, top + rise * t, atan2(rise, u - f)];
  });
}
