// The vehicles of a fight for command posts, as the player sees them: on the ground and coming down to it, the rounds
// and shells between them, and which of the enemy's the player knows of. All of it is the chase's.
import { sideInk } from '../../platform/postMark.ts';
import type { ConquestState } from '../../rules/operation.ts';
import type { RaiderState, VehicleState } from '../../rules/vehicles.ts';
import type { Run } from '../run.ts';
import { drawFall, landing, shell, tracer } from '../vehicles/rounds.ts';
import { drawVehicle } from '../vehicles/vehicle.ts';
import { g, near, prefs, run } from './frame.ts';
import { relief } from './level.ts';

/** Metres past which a vehicle is not drawn. */
const seen = 520;
/** Seconds a vehicle that has just fired is known of, wherever it is. */
const heard = 4;

type Gunner = Pick<RaiderState, 'id' | 'charge'> & { readonly duty: string };
export interface Foe {
  readonly raider: Gunner;
  readonly car: VehicleState;
}
/** Those of some gunners whose vehicle is still in the fight. */
export const fighting = (gunners: readonly Gunner[]): Foe[] =>
  gunners.flatMap((raider) => {
    const car = run.vehicles?.find((each) => each.id === raider.id);
    return car && car.wrecked === null ? [{ raider, car }] : [];
  });

/** The enemy's vehicles that a player knows of: those near them, those with a gun on somebody and those just heard. */
export const foesOf = ({ armour }: Pick<ConquestState<unknown>, 'armour'>, within: number) =>
  fighting(armour.crews.filter(({ side }) => side === 'theirs')).filter(
    ({ car, raider }) =>
      near(car.x, car.z) < within * (raider.duty === 'hold' ? 1 : 1.5) || run.t - (car.turret.fired ?? -9) < heard,
  );

/** Every vehicle with what it fires, over the mission's ground. `mark` puts the squad's side's mark over a place. */
export function drawArmour(mark: (x: number, y: number, z: number, size: number) => void) {
  const { conquest, vehicles = [], t, trace } = run;
  if (!conquest) return;
  const { armour, ride } = conquest,
    { steady } = prefs;
  for (const car of vehicles) {
    const off = near(car.x, car.z),
      crew = armour.crews.find(({ id }) => id === car.id);
    if (!crew || off > seen) continue;
    const foe = crew.side === 'theirs',
      mine = ride?.id === car.id;
    const { muzzle } = drawVehicle(g, car, t, steady, relief, crew, { foe });
    if (!foe && !mine && car.wrecked === null) mark(car.x, car.y + (car.frame === 'meerkat' ? 5.2 : 3.4), car.z, 1.6);
    if (car.frame === 'meerkat' || car.turret.fired === null) continue;
    const age = t - car.turret.fired;
    if (foe) tracer(g, muzzle, crew.tracer, age, '#ff8238', '#fff0c0', 0.055);
    else tracer(g, muzzle, crew.tracer, age, '#ffd27a', '#ffffff', 0.05);
    if (!mine || !trace) continue;
    landing(g, [trace.x, trace.y, trace.z], t - trace.born, trace.impact, trace.born * 7, steady);
    if (!steady && age < 0.05) g.light(...muzzle, '#ffb863', 0.28, 5);
  }
  for (const one of armour.shells) shell(g, one, t);
  for (const { frame, side, x, z, yaw, at } of armour.falls)
    drawFall(g, { frame, side: conquest[side] }, [x, relief(x, z), z], yaw, t - at, t, steady, relief, {
      foe: side === 'theirs',
    });
}

/** Every vehicle the player knows of from above, for the wrist's map. */
export const mapped = ({ armour }: NonNullable<Run['conquest']>, within: number) => [
  ...fighting(armour.crews.filter(({ side }) => side === 'ours')).map(({ car }) => ({ car, ink: sideInk.ours })),
  ...foesOf({ armour }, within).map(({ car }) => ({ car, ink: sideInk.theirs })),
];
