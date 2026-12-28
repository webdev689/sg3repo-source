// The survey carries the same Panther rig and dashboard packets as a deployment. Use its live vehicle model,
// steering, wheel and crew poses, suspension, lamps, wear and driver camera.
import { rgba } from '../../client/src/mission/field/kit.ts';
import { finishArmour } from '../../client/src/mission/field/armour.ts';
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

// The approved first-person sheet includes both the wheel and the fingers.
// Draw its 49 poses at the steering column, so looking aside leaves both behind.
const seat = [-0.505, 1.768, -0.332] as const;
const rest = -0.2725816030710086;
const focal = 2.16;
export function wheelPoses(texture: OffscreenCanvas) {
  if (texture.width !== 1344 || texture.height !== 756) throw new Error('Incomplete driving sheet');
  const poses = Array.from({ length: 49 }, (_, frame) => {
    const unit = 0.225 / (54 * focal);
    const corner = (x: number, y: number) => [
      (x - 96) * unit,
      (54 - y) * unit,
      -0.225,
      1,
      1,
      1,
      (x + 192 * (frame % 7)) / texture.width,
      (y + 108 * Math.floor(frame / 7)) / texture.height,
    ];
    const a = corner(16, 45),
      b = corner(176, 45),
      c = corner(176, 108),
      d = corner(16, 108);
    return { texture, vertices: new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]) };
  });
  return { poses, seat, pitch: rest };
}
async function wheel(bytes: Uint8Array<ArrayBuffer>) {
  const sheet = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const texture = rgba(sheet.width, sheet.height);
  texture.getContext('2d')!.drawImage(sheet, 0, 0);
  sheet.close();
  return wheelPoses(texture);
}

/** Seat the eye above the driver's hips. The hand turns relative to the moving cabin, including its bank. */
export function cockpitView(car: VehicleState, look: Pick<Camera, 'yaw' | 'pitch'>, grip = false): Camera {
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll))),
    [x, y, z] = move(body, grip ? seat : [-0.505, 1.76, -0.42], [car.x, car.y, car.z]),
    orbit = clamp(angle(look.yaw - car.yaw), -1.38, 1.38),
    pitch = clamp(look.pitch + (grip ? 0.235 + rest : 0.12), grip ? rest : -0.69, 0.25),
    view = compose(body, compose(turn(orbit), tilt(pitch))),
    [a, b, c] = view[2];
  return {
    x,
    y,
    z,
    yaw: Math.atan2(-a, c),
    pitch: Math.asin(clamp(-b, -1, 1)),
    roll: Math.atan2(-view[0][1], view[1][1]),
    fov: grip ? 2 * Math.atan(1 / focal) : 1.33,
  };
}

export let surveyRig: ReturnType<typeof decodePanther>;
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
  finishArmour(ctx);
  const rig = decodePanther(bytes(assets.panther).buffer, skin);
  surveyRig = rig;
  await loadCabin(rig, [bytes(assets.cabin).buffer, crew, dial]);
  const grip = assets.grip ? await wheel(bytes(assets.grip)) : undefined;
  let camera: DriveCamera | undefined;
  const ride = (ask: Draw, state: SurveyRun, field: Pick<Field, 'height' | 'solids' | 'stands'>) => {
    const car = state.vehicles?.[0],
      inside = state.driving && !!ask.cockpit;
    if (!state.driving || inside) camera = undefined;
    if (!car) return;
    const draw = (g: FieldG) => {
      if (Math.hypot(g.cam.x - car.x, g.cam.z - car.z) > 420) return;
      drawVehicle(g, car, state.t, ask.steady, (x, z) => field.height(x, z, car.y + 1), undefined, {
        panther: rig,
        inside: insideOf(g, car, state.t, inside, grip),
      });
    };
    if (!state.driving) return { draw };
    if (inside) return { draw, cam: cockpitView(car, state.p, !!grip) };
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
  return Object.assign(ride, { gripped: !!grip });
}
