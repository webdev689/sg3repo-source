// The survey carries the same Panther rig and dashboard packets as a deployment. Use its live vehicle model,
// steering, wheel and crew poses, suspension, lamps, wear and driver camera.
import { rgba } from '../../client/src/mission/field/kit.ts';
import { finishArmour } from '../../client/src/mission/field/armour.ts';
import { decodePanther } from '../../client/src/mission/field/pantherRig.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import type { Run } from '../../client/src/mission/run.ts';
import { DriveCamera } from '../../client/src/mission/scene/driveCamera.ts';
import type { Field } from '../../client/src/mission/scene/frame.ts';
import { angle } from '../../client/src/mission/scene/shared.ts';
import { cockpitView, pantherSeat } from '../../client/src/mission/vehicles/pantherSeat.ts';
import type { HandTable } from '../../client/src/mission/arms/hands.ts';
import { insideOf, loadCabin, loadWheel, wheelPoses as poses } from '../../client/src/mission/vehicles/cabin.ts';
import { drawVehicle } from '../../client/src/mission/vehicles/vehicle.ts';
import type { Assets, Draw } from './messages.ts';
import type { SurveyRun } from './movement.ts';

// The optional earlier review includes the wheel and hands on one sheet.
export { cockpitView };
export const wheelPoses = (texture: OffscreenCanvas) => poses(texture, true);
async function wheel(bytes: Uint8Array<ArrayBuffer>) {
  const sheet = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const texture = rgba(sheet.width, sheet.height);
  texture.getContext('2d')!.drawImage(sheet, 0, 0);
  sheet.close();
  return wheelPoses(texture);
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
  if (!grip && assets.wheel) {
    const [image, table] = assets.wheel;
    const sheet = await createImageBitmap(new Blob([bytes(image)], { type: 'image/png' }));
    await loadWheel(2, [sheet, JSON.parse(new TextDecoder().decode(bytes(table))) as HandTable]);
    sheet.close();
  }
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
        inside: insideOf(g, car, state.t, inside ? 'wheel' : undefined, grip ?? (assets.wheel ? 2 : undefined)),
      });
    };
    if (!state.driving) return { draw };
    if (inside)
      return {
        draw,
        cam:
          !grip && assets.wheel
            ? pantherSeat(car, state.p, 'wheel', false, ask.width / ask.height)
            : cockpitView(car, state.p, !!grip),
      };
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
  return Object.assign(ride, { gripped: !!grip || !!assets.wheel });
}
