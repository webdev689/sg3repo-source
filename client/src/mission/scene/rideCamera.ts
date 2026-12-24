// The view from a vehicle's turret: the camera the rules place behind it, and how the ground and what hits the hull
// shake it.
import type { VehicleState } from '../../rules/vehicles.ts';
import type { Mount } from '../mount.ts';
import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import { prefs } from './frame.ts';
import { abs, clamp, cos, ease, max, mix, sin } from './shared.ts';

/** Where the eye hangs for a look, as `hang` in the rules' `vehicle/turret.rs` has it. A screen faster than the rules
 *  draws looks they have not seen yet: an eye left where they last had it would swing the hull to and fro. */
function hung(car: VehicleState, { boom }: Mount, yaw: number, pitch: number, floor: Floor) {
  const [arm, side, high, tip] = boom,
    out = arm * cos(pitch - tip),
    x = car.x + cos(yaw) * side - sin(yaw) * out,
    z = car.z + sin(yaw) * side + cos(yaw) * out;
  return { x, y: max(car.y + high - arm * sin(pitch - tip), floor(x, z) + 0.55), z };
}

/** The camera: the eye and the look are the rules', so the crosshair and the gun agree. */
export function rideCamera(run: Run, mount: Mount, steady: boolean, floor: Floor): Camera {
  const { p, t, shake, recoil } = run;
  const strength = steady ? 0 : (prefs.shake ?? 1);
  const car = run.vehicles!.find((each) => each.id === mount.id)!;
  const eye = hung(car, mount, p.yaw, p.pitch, floor);
  const pace = clamp(abs(car.speed) / 20);
  // The ground under the wheels, and what hits the hull.
  const rumble = strength * pace * (1 - 0.6 * mount.close) * 0.0017;
  const jolt = strength * shake * (sin(t * 83) * 0.03 + sin(t * 121) * 0.02);
  return {
    ...eye,
    y: eye.y + rumble * 6 * sin(t * 37),
    yaw: p.yaw + jolt + rumble * sin(t * 53),
    pitch: p.pitch + jolt * 0.7 + rumble * sin(t * 71) + strength * recoil * 0.0035,
    fov: mix(1.14 + (steady ? 0 : 0.03 * pace), 0.72, ease(mount.close)),
  };
}
