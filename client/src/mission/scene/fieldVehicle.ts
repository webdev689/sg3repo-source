// Every hull on the field uses the same gun, crew and support points, including after a change of driver.
import { handOf } from '../../platform/fieldIdentity.ts';
import type { CrewState, VehicleState } from '../../rules/vehicles.ts';
import { move } from '../field/pantherRig.ts';
import { stationGun } from '../mount.ts';
import type { Point } from '../render/g.ts';
import { insideOf } from '../vehicles/cabin.ts';
import { pantherCrew } from '../vehicles/pantherCrew.ts';
import { distantMotors } from '../vehicles/motorPool.ts';
import { landing, tracer } from '../vehicles/rounds.ts';
import { drawVehicle, type Look } from '../vehicles/vehicle.ts';
import { distantArmour } from '../vehicles/vehicleLod.ts';
import { barrelWake, hullWake, type BattleView } from './conquestEffects.ts';
import { g, prefs, profile, run } from './frame.ts';
import { relief } from './level.ts';

type Crew = Omit<CrewState, 'side'>;
type Mount = ReturnType<typeof drawVehicle>;
/** Metres beyond which the crew cannot be seen through a Panther's windows. */
const CLEAR = 70;

/** Measure from the eye, which can be on a different part of the field from the player. */
export const rangeOf = (car: VehicleState) => Math.hypot(car.x - g.cam.x, car.z - g.cam.z);

/** Use only a shot from the gunner on the current firing tick. The army reports an endpoint for its own fire. */
function roofShot(car: VehicleState, mount: Mount, fired: number, crew: Crew | undefined, foe: boolean, off: number) {
  const { t, ride, squad } = run;
  const { muzzle, gun } = mount;
  const tip = 'traceFrom' in mount ? mount.traceFrom : undefined;
  const mine = ride?.id === car.id && 'boom' in ride;
  const other = squad?.mates.find(
    ({ slot, aboard, trace }) =>
      (typeof crew?.pad === 'number' ? crew.pad === slot : aboard === car.id) &&
      trace &&
      Math.abs(trace.born - fired) < 0.01,
  );
  const candidate = mine ? run.trace : other?.trace;
  const trace = candidate && Math.abs(candidate.born - fired) < 0.01 ? candidate : undefined;
  const to: Point = trace ? [trace.x, trace.y, trace.z] : (crew?.tracer ?? move(gun, [0, 0, -95], muzzle));
  const width = !prefs.steady && !mine ? Math.min(0.14, off * 0.0017) : 0;
  if (foe) tracer(g, muzzle, to, t - fired, '#ff8238', '#fff0c0', Math.max(0.055, width), tip);
  else tracer(g, muzzle, to, t - fired, '#ffd27a', '#ffffff', Math.max(0.05, width), tip);
  if (trace) landing(g, to, t - trace.born, trace.impact, trace.born * 7, prefs.steady);
}

export function fieldVehicle(
  car: VehicleState,
  off: number,
  crew: Crew | undefined,
  foe: boolean,
  see?: BattleView,
  look?: Look,
) {
  const { t, ride, conquest } = run;
  const { steady } = prefs;
  const mine = ride?.id === car.id;
  const sight = mine && 'target' in ride ? ride.target : undefined;
  const chair = g.cam.cabin === car.id && mine && 'chair' in ride ? ride.chair : undefined;
  const distant = crew && !chair && distantArmour(g, car, ride?.id);
  const inside =
    car.frame === 'panther' && car.wrecked === null && !distant && g.cam.gunner !== car.id && (chair || off < CLEAR)
      ? insideOf(
          g,
          car,
          steady ? 0 : t,
          chair,
          chair === 'wheel' ? handOf(run, profile) : undefined,
          pantherCrew(run, profile, car),
        )
      : undefined;
  const assets = conquest?.combined?.assets;
  // A bridge or deck overhead cannot receive this vehicle's wheel shadows.
  const ground = (x: number, z: number) => relief(x, z, car.y);
  const mount = drawVehicle(g, car, t, steady, ground, crew, {
    ...look,
    ...(distant && distantMotors),
    foe,
    sight,
    inside,
    sceneSmoke: car.wrecked !== null && !!assets?.some((a) => a.kind === 'smoke' && a.id === car.id),
  });
  if (!steady && see) hullWake(g, car, t, see, ground);
  const fired = car.turret.fired;
  const arms = stationGun(car);
  const { muzzle } = mount;
  if (car.wrecked !== null || fired === null || fired > t || arms === 'rack') return { muzzle };
  // Only the active gun station has a near-field barrel. Keep the other mount for lighting and army effects.
  const tip = 'sight' in mount ? mount.sight?.muzzle : 'visor' in mount ? mount.visor?.muzzle : undefined;
  // All ballistic rounds are drawn once from the room's round or shell list. Flak draws its own paired tracers.
  if (arms === 'roof' && !assets?.some((a) => a.id === car.id && a.kind === 'flak'))
    roofShot(car, mount, fired, crew, foe, off);
  if (!steady) {
    // A fitted sight draws its own discharge. A second plume at the world muzzle can cover the reticle.
    if (see && g.cam.gunner !== car.id) barrelWake(g, car, muzzle, t, mine, see);
    if (t - fired < 0.05) g.light(...muzzle, '#ffb863', 0.28, 5, 'muzzle');
  }
  return { muzzle, tip };
}
