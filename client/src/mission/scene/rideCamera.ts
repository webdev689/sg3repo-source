// The view from a vehicle: the camera the rules place behind its turret, how the ground and what hits the hull shake
// it, and, in one that was called down, its driver's (`driveCamera.ts`).
import type { VehicleState } from '../../rules/vehicles.ts';
import { called, gunned, type Mount } from '../mount.ts';
import type { RideState } from '../../rules/vehicles.ts';
import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import { DriveCamera, lens } from './driveCamera.ts';
import { edge, field, prefs, rearView } from './frame.ts';
import { abs, clamp, cos, ease, max, min, mix, sin } from './shared.ts';

/** Where the eye hangs for a look, as `hang` in the rules' `vehicle/turret.rs` has it. A screen faster than the rules
 *  draws looks they have not seen yet: an eye left where they last had it would swing the hull to and fro. */
function hung(car: VehicleState, { boom }: Mount, yaw: number, pitch: number, floor: Floor) {
  const [arm, side, high, tip] = boom,
    out = arm * cos(pitch - tip),
    x = car.x + cos(yaw) * side - sin(yaw) * out,
    z = car.z + sin(yaw) * side + cos(yaw) * out;
  return { x, y: max(car.y + high - arm * sin(pitch - tip), floor(x, z) + 0.55), z };
}

const driving = new DriveCamera();
/** A called vehicle's lens by how far it is tipped up over the roof, from the hip, and down the sights. */
const LENS = { panther: [1.76, 1.45, 2.9], meerkat: [1.72, 1.42, 2.7] } as const;
/** How far under the look a boom runs that is not tipped up at all. */
const UNDER = 0.055;

/** The camera: the eye and the look are the rules', so the crosshair and the gun agree. */
export function rideCamera(run: Run, mount: RideState, steady: boolean, floor: Floor): Camera {
  const { p, t, shake, recoil } = run;
  const strength = steady ? 0 : (prefs.shake ?? 1);
  const car = run.vehicles!.find((each) => each.id === mount.id)!;
  const jolt = strength * shake * (sin(t * 83) * 0.03 + sin(t * 121) * 0.02);
  if (called(mount)) {
    const rolling = car.roam?.tumbles;
    if (!gunned(mount) || rolling) {
      const orbit = 'orbit' in mount ? mount.orbit : 0;
      const view = driving.view(run, car, { orbit }, field, edge.w / edge.h > 1.25, rearView && !rolling);
      return { ...view, roll: steady ? 0 : view.roll!, yaw: view.yaw + jolt, pitch: view.pitch + jolt * 0.7 };
    }
    const [, , , tip, down = 0] = mount.boom,
      [hip, over, sights] = LENS[car.frame];
    return {
      ...hung(car, mount, p.yaw, p.pitch, floor),
      yaw: p.yaw + jolt,
      pitch: p.pitch - down + jolt * 0.7,
      fov: lens(mix(mix(hip, over, min(1, tip - UNDER)), sights, mount.close)),
    };
  }
  if (!gunned(mount)) throw new Error('A seat without a gun is only in a called vehicle');
  const eye = hung(car, mount, p.yaw, p.pitch, floor);
  const pace = clamp(abs(car.speed) / 20);
  // The ground under the wheels, and what hits the hull.
  const rumble = strength * pace * (1 - 0.6 * mount.close) * 0.0017;
  return {
    ...eye,
    y: eye.y + rumble * 6 * sin(t * 37),
    yaw: p.yaw + jolt + rumble * sin(t * 53),
    pitch: p.pitch + jolt * 0.7 + rumble * sin(t * 71) + strength * recoil * 0.0035,
    fov: mix(1.14 + (steady ? 0 : 0.03 * pace), 0.72, ease(mount.close)),
  };
}
