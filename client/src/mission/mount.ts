// The vehicle the player is in, in the opening's chase and on a mission's own ground alike, and what they do in it.
import { SCALE } from './field/meerkatGauge.ts';
import { stageOf } from '../platform/introStage.ts';
import type { ConquestState } from '../rules/operation.ts';
import type { MissionState } from '../rules/mission.ts';
import type {
  Arms,
  GunSeatState,
  RideSeatState,
  RideState,
  RoamState,
  SightsState,
  VehicleState,
} from '../rules/vehicles.ts';
import { mastiffArmFor } from './ordnance/clock.ts';

/** Whether a Mastiff may be seen and heard: one was brought, called down by another player or sent to an army. */
export function mastiffDue(run: Pick<MissionState, 'brought' | 'falls' | 'vehicles' | 'conquest'>): boolean {
  if (run.brought?.some(({ slot }) => mastiffArmFor(slot))) return true;
  const hulls = [run.falls, run.conquest?.armour.falls, run.vehicles];
  return hulls.some((some) => some?.some(({ frame }) => frame === 'mastiff'));
}

/** Height and half-width of the vehicle as seen through the gun and strike sights, turret included. */
export const bracketSize = (car: VehicleState): readonly [number, number] =>
  car.frame === 'mastiff' ? [5, 2] : car.frame === 'meerkat' ? [2 * SCALE, 2.2] : [2.7, 1.5];

/** Metres from one left footfall to the next. Even steps plant the left sole and odd ones the right. */
export const MASTIFF_STRIDE = 4.8;
export const mastiffStep = (car: Pick<VehicleState, 'left'>) => car.left / (MASTIFF_STRIDE / 2);
/** How fast the Mastiff's legs go, metres a second ahead and to its right. A blow stops the hull before them. */
export const mastiffLegs = ({ speed, slip, roam }: Pick<VehicleState, 'speed' | 'slip' | 'roam'>) => {
  const [ahead, side] = roam?.legs ?? [0, 0];
  return [speed + ahead, slip + side] as const;
};
/** Share of the Mastiff's full run on level ground (stride in drive.rs). */
export const mastiffPace = (car: Pick<VehicleState, 'speed' | 'slip' | 'roam'>) =>
  Math.min(1, Math.hypot(...mastiffLegs(car)) / 10);
/** How hard the Mastiff last came down, up to 1 at 10 m/s and faster, for as long as its legs take to settle. */
export const mastiffBlow = ({ impact = 0, settle = 0 }: Partial<Pick<RoamState, 'impact' | 'settle'>> = {}) =>
  settle && impact / settle;

/** The sight, the ammunition panel and the two manual breeches use the same cycle as the room. */
export function loadSeconds(arms: Arms) {
  return arms === 'siege' ? 2.4 : arms === 'cannon' ? 2.1 : 0;
}
export function stationGun({ frame, roam, arms }: VehicleState): Arms {
  return roam?.arms ?? arms ?? (frame === 'mastiff' ? 'machine' : frame === 'meerkat' ? 'cannon' : 'roof');
}

/** The last fifth of a belt shows on the gauge and trips the pilot's reserve warning once. */
export const beltLow = ([left, all]: readonly [number, number]) => left > 0 && left * 5 <= all;

/** Whoever has a vehicle's gun. */
export type Mount = SightsState & { readonly id: number };
/** Whoever has a seat in a vehicle that was called down. */
export type Seat = { readonly id: number } & (GunSeatState | RideSeatState);

export function mountOf({ step, pursuit, ride }: Pick<MissionState, 'step' | 'pursuit' | 'ride'>) {
  if (!pursuit) return ride;
  return stageOf(step).mounted ? { ...pursuit, id: pursuit.ride } : undefined;
}
/** Whether the player has its gun. */
export const gunned = (ride: RideState): ride is Mount => 'boom' in ride;
/** A centred, zero-length mounting puts the eye on the gun station. Older rooms send an external boom. */
export const firstPersonGun = (ride: RideState): ride is Mount & { readonly boom: readonly [0, 0, number, 0] } =>
  gunned(ride) && ride.boom[0] === 0 && ride.boom[1] === 0 && ride.boom[3] === 0;
/** Whether it came from a commander’s vehicle call. */
export const called = (ride: RideState): ride is Seat => 'chair' in ride;
/** Recovery rights a stuck or overturned vehicle without restoring any damage. */
export function needsRecovery({ ride, vehicles }: Pick<MissionState, 'ride' | 'vehicles'>): boolean {
  if (!ride || !called(ride) || ride.chair !== 'wheel') return false;
  const car = vehicles?.find(({ id }) => id === ride.id);
  return !!car?.roam && (car.roam.tipped || ride.stuck >= 2);
}
/** The dashboard, Codex and drill show the worse of hull loss and average panel damage. */
export const worn = ({ hp, full, roam }: Pick<VehicleState, 'hp' | 'full' | 'roam'>) =>
  Math.min(1, Math.max(0, 1 - hp / full, (roam?.sides?.reduce((sum, side) => sum + side, 0) ?? 0) / 4));
/** Reserve 100% for a completely restored hull, even when only one panel still needs the drill. */
export function hullPercent(car: Parameters<typeof worn>[0]) {
  const wear = worn(car);
  return wear === 0 ? 100 : Math.min(99, Math.floor(100 * (1 - wear) + 1e-8));
}
/** Whether the player drives it so. */
export const drives = (ride: RideState | undefined) => !!ride && called(ride) && ride.chair === 'wheel';

/** The shared visual and sound rig reads the running gear, without giving an army vehicle a second set of seats. */
export function withGear(car: VehicleState, battle: ConquestState<unknown> | undefined): VehicleState {
  const gear = !car.roam && battle?.armour.crews.find(({ id }) => id === car.id)?.gear;
  return gear ? { ...car, roam: gear } : car;
}
