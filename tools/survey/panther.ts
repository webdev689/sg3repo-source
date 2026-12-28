// The survey carries the same Panther rig and dashboard packets as a deployment. Use its live vehicle model,
// steering, wheel and crew poses, suspension, lamps, wear and driver camera.
import { rgba } from '../../client/src/mission/field/kit.ts';
import { bank, compose, decodePanther, move, tilt, turn } from '../../client/src/mission/field/pantherRig.ts';
import type { Camera, FieldG } from '../../client/src/mission/render/g.ts';
import type { Run } from '../../client/src/mission/run.ts';
import { DriveCamera } from '../../client/src/mission/scene/driveCamera.ts';
import type { Field } from '../../client/src/mission/scene/frame.ts';
import { angle, clamp } from '../../client/src/mission/scene/shared.ts';
import { insideOf, loadCabin } from '../../client/src/mission/vehicles/cabin.ts';
import { drawVehicle } from '../../client/src/mission/vehicles/vehicle.ts';
import type { VehicleState } from '../../client/src/rules/vehicles.ts';
import type { Assets, Draw } from './messages.ts';
import type { SurveyRun } from './movement.ts';

/** Seat the eye above the driver's hips. The hand turns relative to the moving cabin, including its bank. */
export function cockpitView(car: VehicleState, look: Pick<Camera, 'yaw' | 'pitch'>): Camera {
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll))),
    [x, y, z] = move(body, [-0.505, 1.76, -0.42], [car.x, car.y, car.z]),
    orbit = clamp(angle(look.yaw - car.yaw), -1.38, 1.38),
    pitch = clamp(look.pitch + 0.12, -0.69, 0.25),
    view = compose(body, compose(turn(orbit), tilt(pitch))),
    [a, b, c] = view[2];
  return {
    x,
    y,
    z,
    yaw: Math.atan2(-a, c),
    pitch: Math.asin(clamp(-b, -1, 1)),
    roll: Math.atan2(-view[0][1], view[1][1]),
    fov: 1.33,
  };
}

export async function panther(assets: Assets, bytes: (encoded: string) => Uint8Array<ArrayBuffer>) {
  const inflate = async (encoded: string) =>
    new Uint8Array(
      await new Response(
        new Blob([bytes(encoded)]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer(),
    );
  const [image, crew, dial] = await Promise.all([
    createImageBitmap(new Blob([bytes(assets.armour)], { type: 'image/png' })),
    inflate(assets.crew),
    inflate(assets.speed),
  ]);
  const skin = rgba(image.width, image.height),
    ctx = skin.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  image.close();
  // The glass samples the unpainted corner of the vehicle sheet (armour.ts).
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1, 1);
  const rig = decodePanther(bytes(assets.panther).buffer, skin);
  await loadCabin(rig, [bytes(assets.cabin).buffer, crew, dial]);
  let camera: DriveCamera | undefined;
  return (ask: Draw, state: SurveyRun, field: Pick<Field, 'height' | 'solids' | 'stands'>) => {
    const car = state.vehicles?.[0],
      inside = state.driving && !!ask.cockpit;
    if (!state.driving || inside) camera = undefined;
    if (!car) return;
    const draw = (g: FieldG) => {
      if (Math.hypot(g.cam.x - car.x, g.cam.z - car.z) > 420) return;
      drawVehicle(g, car, state.t, ask.steady, (x, z) => field.height(x, z, car.y + 1), undefined, {
        panther: rig,
        inside: insideOf(g, car, state.t, inside),
      });
    };
    if (!state.driving) return { draw };
    if (inside) return { draw, cam: cockpitView(car, state.p) };
    camera ??= new DriveCamera();
    // DriveCamera reads the mission clock and seat look. Its groundClearance uses the local contacts only.
    const driver: Pick<Run, 't'> & { p: Pick<Run['p'], 'yaw' | 'pitch'> } = state;
    const cam = camera.view(
      driver as Run,
      car,
      { orbit: angle(state.p.yaw - car.yaw) },
      field as Field,
      ask.width / ask.height > 1.25,
      false,
    );
    if (ask.steady) cam.roll = 0;
    return { draw, cam };
  };
}
