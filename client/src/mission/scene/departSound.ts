// What the drive out of the yard sounds like: the climb into the turret, the motor from inside it and then from where
// the camera stands as the Panther comes by, the fence, and the road.
import type { VehicleState } from '../../rules/vehicles.ts';
import { DRIVE, placeAt, rolledOut, STANDS, VERGE } from './departClock.ts';
import type { Ear, FilmSound } from './filmSound.ts';
import { ease } from './shared.ts';

/** How long the fence throws it about, seconds. */
const THROWN = 0.8;

const from = (x: number, z: number, to: { x: number; z: number }): Ear => ({
  ...{ x, z },
  yaw: Math.atan2(to.x - x, z - to.z),
});

export const departSound: FilmSound = {
  moments: [
    [0.25, 'cloth', -0.2, 1],
    [DRIVE.revs, 'raiderRev', 0, 0.35],
    [1.15, 'cloth', 0.2, 0.8],
    [DRIVE.up - 0.25, 'breechShut', 0, 0.7],
    [DRIVE.pulls, 'drive.brake', 0, 0.9],
    [DRIVE.breaks, 'ram', 0.1, 1],
    [DRIVE.breaks + 0.03, 'wireSnap', -0.4, 0.8],
    [DRIVE.breaks + 0.12, 'doorBreak', 0.25, 0.7],
    [DRIVE.breaks + 0.5, 'looseGlass', -0.2, 0.5],
    [DRIVE.breaks + 0.62, 'hullHit', 0.35, 0.8],
    [DRIVE.road + 0.15, 'drive.brake', -0.3, 0.7],
    [11.2, 'turretHot', 0, 0.25],
    [12.4, 'breechShut', 0, 0.6],
  ],
  rolling: ({ age, p, vehicles, pursuit }) => {
    const car = vehicles?.find((each) => (pursuit ? each.id === pursuit.ride : !each.side));
    if (!car) return [];
    // Inside it: until the player is up, and as the camera comes back down to them.
    if (age < DRIVE.up || age >= VERGE.until) return [[idling(car, age), p, true]];
    if (pursuit) {
      const ahead = pursuit.pace * (VERGE.until - age) + VERGE.short;
      return [[car, from(car.x - VERGE.off, car.z - ahead, car), false]];
    }
    const { s, speed } = rolledOut(age),
      at = placeAt(s);
    const stand = STANDS.find(({ until }) => age < until) ?? STANDS[1];
    const since = age - DRIVE.breaks,
      skid = since > 0 && since < THROWN ? 0.6 : 0;
    const seen: VehicleState = { ...car, ...at, speed, throttle: 1, skid, rpm: 0.3 + 0.62 * ((speed / 9.5) % 1) };
    return [[seen, from(stand.x, stand.z, at), false]];
  },
};

/** The motor before it moves: a rev as the player climbs, and down again. */
function idling(car: VehicleState, u: number): VehicleState {
  if (u > DRIVE.up) return car;
  const rev = ease((u - DRIVE.revs) / 0.35) * (1 - 0.7 * ease((u - DRIVE.revs - 0.6) / 0.7));
  return { ...car, running: true, throttle: rev, rpm: 0.16 + 0.5 * rev };
}
