// What the Repair Tool reaches, as the rules measure it (`repairs.rs`), and the road out of the relay's yard: the
// tool, the disabled Panther and the crew who climb aboard it.
import { SCALE } from './field/meerkatGauge.ts';
import type { MotorState, VehicleState } from '../rules/vehicles.ts';

/** Half a hull's width and length, and how near it the tool works, metres. */
const half = { panther: [1.3, 2.52], meerkat: [1.1 * SCALE, 1.75 * SCALE] } as const;
const REACH = 2.1;

/** Where the Repair Tool lands, on the far side of the ring (`TOOL` in `finale.rs`). */
export const landing = { x: 0, z: -102.7 } as const;

type Place = { readonly x: number; readonly z: number };
type Yard = MotorState & {
  readonly p: Place;
  readonly wave: number;
  readonly action?: string;
  readonly thrown?: unknown;
  readonly support?: { readonly flight?: unknown } | null;
};

/** How far a place is from a vehicle's hull. */
export function hullGap(car: VehicleState, { x, z }: Place) {
  const [dx, dz] = [x - car.x, z - car.z],
    [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
  const [wide, long] = half[car.frame];
  return Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - wide), Math.max(0, Math.abs(dz * c - dx * s) - long));
}

/** The damaged machine that a hold of Interact mends from where the player stands. */
export function mendable({ tool, vehicles, p }: Yard): VehicleState | undefined {
  return tool && vehicles?.find((car) => car.wrecked === null && car.hp < car.full && hullGap(car, p) < REACH);
}

/** What the player is to do in the yard once the riflemen are down, by the keys they play with. */
export function yardGuide(run: Yard, touch: boolean, pad: boolean) {
  const key = touch ? 'Use' : pad ? 'A' : 'E';
  const car = run.vehicles?.[0];
  const ring = { x: 0, z: -101 };
  if (!car || run.wave < 1)
    return {
      order: 'Hold the yard',
      stop: { ...ring, title: 'Transmat', hint: 'Coils cut' },
      action: 'The ring cannot send you home.',
      hint: 'Wait for the commander.',
    };
  const panther = { x: car.x, z: car.z };
  const near = hullGap(car, run.p) < REACH;
  const done = Math.floor((100 * car.hp) / car.full);
  if (!run.tool)
    return {
      order: 'Take the Repair Tool',
      stop: { ...landing, title: 'Repair Tool', hint: 'On the ring' },
      action: 'Pick it up from the ring.',
      hint: 'The Panther by the east fence needs it.',
      ...(Math.hypot(run.p.x - landing.x, run.p.z - landing.z) < 3.45 && { prompt: key + '   Take the Repair Tool' }),
    };
  if (car.hp < car.full)
    return {
      order: 'Repair the Panther',
      stop: { ...panther, title: 'Panther', hint: `Hull ${done}%` },
      action: `Hold ${key} beside the hull.`,
      hint: run.wave > 3 ? 'The recruits cover you.' : 'Stay within reach of it.',
      ...(near && { prompt: `Hold ${key}   Repair the Panther`, reading: done + '%', progress: car.hp / car.full }),
    };
  if (run.wave === 5)
    return {
      order: 'Clear the north fence',
      stop: { x: 0, z: -134, title: 'North fence', hint: 'Riflemen' },
      action: 'Help the recruits finish them.',
      hint: 'The crew board once the yard is quiet.',
      ...(near && { prompt: 'Clear the fence first' }),
    };
  const all = !!run.allies?.length && run.allies.every((ally) => ally.aboard);
  // What the player has thrown or called down lands before the rules let them leave.
  const called = run.action === 'throw' || !!run.thrown || !!run.support?.flight;
  return {
    order: 'Board the Panther',
    stop: { ...panther, title: 'Panther', hint: all ? 'Ready to leave' : 'Crew boarding' },
    action: 'Take the gun on its roof.',
    hint: 'The second ring is ten klicks out.',
    ...(near && { prompt: !all ? 'Wait for the crew' : called ? 'Wait for your orbital' : key + '   Take the gun' }),
  };
}
