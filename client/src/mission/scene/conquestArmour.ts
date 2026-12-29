// The vehicles of a fight for command posts, as the player sees them: on the ground and coming down to it, the rounds
// and shells between them, and which of the enemy's the player knows of. All of it is the chase's.
import { sideInk } from '../../platform/postMark.ts';
import type { ConquestState } from '../../rules/operation.ts';
import { aboveHull, type RaiderState, type VehicleState } from '../../rules/vehicles.ts';
import type { Point } from '../render/g.ts';
import { withGear } from '../mount.ts';
import type { Run } from '../run.ts';
import { shell } from '../vehicles/rounds.ts';
import type { BattleView } from './conquestEffects.ts';
import { fieldVehicle, rangeOf } from './fieldVehicle.ts';
import { perimeter } from './conquestFire.ts';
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
export function drawArmour(mark: (x: number, y: number, z: number, size: number) => void, see: BattleView) {
  const { conquest, vehicles = [], t, ride } = run;
  if (!conquest) return;
  const mounts = conquest.combined?.assets.some((a) => a.kind === 'howitzer' || a.kind === 'flak')
    ? new Map<number, Point>()
    : undefined;
  let tip: Point | undefined;
  const { armour } = conquest,
    { steady } = prefs;
  for (const car of vehicles) {
    const off = rangeOf(car),
      crew = armour.crews.find(({ id }) => id === car.id);
    if (!crew || off > seen) continue;
    const foe = crew.side === 'theirs',
      mine = ride?.id === car.id;
    if (!foe && !mine && car.wrecked === null) mark(car.x, aboveHull(car), car.z, 1.6);
    // A chassis with a seat of its own is drawn by drawCalled, including its jets and casings.
    if (car.roam) continue;
    const mount = fieldVehicle(withGear(car, conquest), off, crew, foe, see);
    if (mine) tip = mount.tip;
    mounts?.set(car.id, mount.muzzle);
  }
  for (const one of armour.shells) {
    shell(g, one, t, one.car === g.cam.gunner && !one.rise ? tip : undefined);
    if (one.rise && one.side && see(one.to, 10, 330)) {
      const [x, , z] = one.to;
      const progress = 1 - Math.min(1, Math.max(0, one.lands - t) / 5.45);
      perimeter(g, { x, z, side: one.side, radius: 5.5, progress }, relief, steady);
    }
  }
  return { mounts, tip };
}

/** Every vehicle the player knows of from above, for the wrist's map. */
export const mapped = ({ armour }: NonNullable<Run['conquest']>, within: number) => [
  ...fighting(armour.crews.filter(({ side }) => side === 'ours')).map(({ car }) => ({ car, ink: sideInk.ours })),
  ...foesOf({ armour }, within).map(({ car }) => ({ car, ink: sideInk.theirs })),
];
