// The view from a vehicle's turret: the camera the rules place behind it, and how the road and what hits the hull
// shake it.
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import { roadY } from '../vehicles/road.ts';
import { prefs } from './frame.ts';
import { abs, clamp, cos, ease, max, mix, sin } from './shared.ts';

/** Where the eye hangs for a look, as `gunner` in the rules' `pursuit.rs` has it. A screen faster than the rules draws
 *  looks they have not seen yet: an eye left where they last had it would swing the hull to and fro. */
function hung(car: VehicleState, { boom, road }: PursuitState, yaw: number, pitch: number) {
  const [arm, side, high, tip] = boom,
    out = arm * cos(pitch - tip),
    z = car.z + sin(yaw) * side + cos(yaw) * out;
  return {
    x: car.x + cos(yaw) * side - sin(yaw) * out,
    y: max(car.y + high - arm * sin(pitch - tip), roadY(road, z) + 0.55),
    z,
  };
}

/** The camera: the eye and the look are the rules', so the crosshair and the gun agree. */
export function rideCamera(run: Run, chase: PursuitState, steady: boolean): Camera {
  const { p, t, shake, recoil } = run;
  const strength = steady ? 0 : (prefs.shake ?? 1);
  const car = run.vehicles!.find((each) => each.id === chase.ride)!;
  const eye = hung(car, chase, p.yaw, p.pitch);
  const pace = clamp(abs(car.speed) / 20);
  // The road under the wheels, and what hits the hull.
  const rumble = strength * pace * (1 - 0.6 * chase.close) * 0.0017;
  const jolt = strength * shake * (sin(t * 83) * 0.03 + sin(t * 121) * 0.02);
  return {
    ...eye,
    y: eye.y + rumble * 6 * sin(t * 37),
    yaw: p.yaw + jolt + rumble * sin(t * 53),
    pitch: p.pitch + jolt * 0.7 + rumble * sin(t * 71) + strength * recoil * 0.0035,
    fov: mix(1.14 + (steady ? 0 : 0.03 * pace), 0.72, ease(chase.close)),
  };
}
