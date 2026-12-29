// Where everyone is and what the sky is doing at each second of the Axis's film, on the ground where the ride came
// to its end. Places are metres across the road and on past the second ring, from the ring's own middle.
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import type { Stance } from '../crew/trooper.ts';
import type { Point } from '../render/g.ts';
import type { Wave } from '../vehicles/roadTiles.ts';
import { roadX, roadYaw } from '../vehicles/road.ts';
import { landHeight } from '../vehicles/roadLand.ts';
import { MARK, PACE, rolled, rolling, SHORT, SPARED, STRIKE, walkOf, type Who } from './axisClock.ts';
import { waveDistance } from './axisShock.ts';
import { clamp, cos, ease, hypot, max, mix, sin } from './shared.ts';

export interface Ground {
  /** The place `across` the road and `ahead` past the ring, `up` metres over the ground there. */
  at(across: number, ahead: number, up?: number): Point;
  /** The ring's own middle. */
  readonly ring: Point;
  /** The heading along the road at the ring. */
  readonly yaw: number;
}

/** Metres from the ride to the ring as the film starts: the way it takes to park, and the walk from there. */
const left = (ride: VehicleState) => rolled(max(6, ride.speed), 9) + SHORT;

/** Metres on to the ring from the ride once the tank is a wreck and the road is clear to it. */
export function ringAhead(cars: readonly VehicleState[], chase: PursuitState, t: number): number | undefined {
  const ride = cars.find((car) => car.id === chase.ride);
  if (!ride || !cars.some((car) => car.frame === 'meerkat' && car.wrecked !== null)) return undefined;
  return ride.speed * max(0, chase.due - t) + left(ride);
}

/** The film's ground, laid from where the ride's state stopped. */
export function groundOf(chase: PursuitState, ride: VehicleState): Ground {
  const { road } = chase,
    middle = ride.z - left(ride),
    centre = roadX(road, middle);
  const at = (across: number, ahead: number, up = 0): Point => {
    // Past the ring, the road gives a bearing. The front and the report travel the straight-line distance
    // to the ring even on a bend. Behind it the walk and the parked Panther still follow the road.
    const offset = roadX(road, middle - ahead) - centre;
    const scale = ahead > 0 ? ahead / hypot(offset, ahead) : 1;
    const z = middle - ahead * scale,
      x = centre + offset * scale + across;
    return [x, landHeight(road, x, z) + up, z];
  };
  return { at, ring: at(0, 0), yaw: roadYaw(road, middle) };
}

/** The ride `u` seconds in: rolling up, then parked beside the way to the ring with its gun at rest. */
export function parked(chase: PursuitState, ride: VehicleState, ground: Ground, u: number): VehicleState {
  const pace = max(6, ride.speed),
    on = rolled(pace, u),
    whole = rolled(pace, 9),
    k = ease(on / whole);
  const z = ride.z - on,
    across = mix(ride.x - roadX(chase.road, ride.z), 3.6, k);
  const x = roadX(chase.road, z) + across;
  const still = u > MARK.parks;
  const lurch = still ? 0.028 * Math.exp(-4 * (u - MARK.parks)) * cos(9 * (u - MARK.parks)) : 0.02 * clamp(u - 1);
  return {
    ...ride,
    x,
    y: ground.at(0, 0)[1] + landHeight(chase.road, x, z) - landHeight(chase.road, ground.ring[0], ground.ring[2]),
    z,
    yaw: roadYaw(chase.road, z) + 0.1 * k,
    speed: rolling(pace, u),
    slip: 0,
    steer: 0,
    skid: still ? 0 : 0.2 * k,
    braking: still ? 0 : clamp(u - 1),
    pitch: -lurch,
    roll: 0,
    left: ride.left + on,
    right: ride.right + on,
    running: u < 9.4,
    turret: {
      ...ride.turret,
      pitch: mix(ride.turret.pitch, -0.24, ease((u - MARK.parks) / 1.4)),
      heat: 0,
      fired: null,
    },
  };
}

/** Where one of them is `u` seconds in, and how they move. */
export function stanceOf(who: Who, ground: Ground, u: number): Stance | undefined {
  const walk = walkOf(who, u);
  if (!walk) return undefined;
  const { across, ahead, pace } = walk;
  const moving = pace > 0.1,
    heading = ground.yaw + walk.turn;
  const [x, y, z] = ground.at(across, ahead);
  return {
    x,
    y: y + (who === 'You' ? 0.13 * ease((1.9 - hypot(across, ahead)) / 0.4) : 0),
    z,
    // Standing, they face the ring.
    yaw: moving ? heading : ground.yaw,
    vx: moving ? sin(heading) * pace : 0,
    vz: moving ? -cos(heading) * pace : 0,
    walked: walk.walked,
    sprint: pace > 2.5,
    aim: 0,
  };
}

/** The wave over the land, once the Axis has struck. */
export function waveAt(ground: Ground, u: number): Wave | undefined {
  if (u < MARK.strikes) return undefined;
  const [x, , z] = ground.at(0, STRIKE);
  const [ax, , az] = ground.ring;
  return { x, z, front: waveDistance(u - MARK.strikes), spared: [ax, az, SPARED] };
}

/** Seconds since the wave passed the place, below zero until it does. */
export const passed = (wave: Wave | undefined, x: number, z: number) =>
  wave ? (wave.front - hypot(x - wave.x, z - wave.z)) / PACE : -1;
