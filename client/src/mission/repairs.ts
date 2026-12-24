// What the Repair Tool reaches, as the rules measure it (`repairs.rs`), and the road out of the relay's yard: the
// tool, the disabled Panther and the crew who climb aboard it.
import type { MotorState, VehicleState } from '../rules/vehicles.ts';

/** Half a hull's width and length, and how near it the tool works, metres. */
const half = { panther: [1.3, 2.52], meerkat: [1.1, 1.75] } as const;
const REACH = 2.1;

type Place = { readonly x: number; readonly z: number };
type Yard = MotorState & { readonly p: Place };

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
export function yardGuide(run: Yard & { readonly wave: number }, touch: boolean, pad: boolean) {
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
      stop: { ...ring, title: 'Repair Tool', hint: 'On the ring' },
      action: 'Pick it up from the ring.',
      hint: 'The Panther by the east fence needs it.',
      ...(Math.hypot(run.p.x, run.p.z + 101) < 3.45 && { prompt: key + '   Take the Repair Tool' }),
    };
  if (car.hp < car.full)
    return {
      order: 'Repair the Panther',
      stop: { ...panther, title: 'Panther', hint: `Hull ${done}%` },
      action: `Hold ${key} beside the hull.`,
      hint: run.wave > 3 ? 'The recruits cover you.' : 'Stay within reach of it.',
      ...(near && { prompt: `Hold ${key}   Repair the Panther`, reading: done + '%', progress: car.hp / car.full }),
    };
  const all = !!run.allies?.length && run.allies.every((ally) => ally.aboard);
  return {
    order: 'Board the Panther',
    stop: { ...panther, title: 'Panther', hint: all ? 'Ready to leave' : 'Crew boarding' },
    action: 'Take the gun on its roof.',
    hint: 'The second ring is ten klicks out.',
    ...(near && { prompt: all ? key + '   Take the gun' : 'Wait for the crew' }),
  };
}
