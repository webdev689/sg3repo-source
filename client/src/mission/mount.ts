// The vehicle the player is in, in the opening's chase and on a mission's own ground alike, and what they do in it.
import { stageOf } from '../platform/introStage.ts';
import type { MissionState } from '../rules/mission.ts';
import type { GunSeatState, RideSeatState, RideState, SightsState } from '../rules/vehicles.ts';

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
/** Whether it was called down, and is driven where its driver likes. */
export const called = (ride: RideState): ride is Seat => 'chair' in ride;
/** Whether a side is bent enough to mend, or the vehicle caught fast, for the buttons a driver has. */
export function needs({ ride, vehicles }: Pick<MissionState, 'ride' | 'vehicles'>): {
  mend: boolean;
  recover: boolean;
} {
  const car = vehicles?.find(({ id }) => id === ride?.id);
  if (!ride || !called(ride) || ride.chair !== 'wheel' || !car?.roam) return { mend: false, recover: false };
  const bent = car.roam.sides.some((side) => side > 0.02);
  return { mend: bent && Math.abs(car.speed) < 3, recover: car.roam.tipped || ride.stuck >= 2 };
}
/** Whether the player drives it so. */
export const drives = (ride: RideState | undefined) => !!ride && called(ride) && ride.chair === 'wheel';
