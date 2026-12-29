import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RideState, RoamState } from '../../rules/vehicles.ts';
import { firstPersonGun } from '../mount.ts';
import { basis, project } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { falling } from '../vehicles/rounds.ts';
import { setFrame, type Frame } from './frame.ts';
import { rideCamera } from './rideCamera.ts';
import { REF_SCREEN } from './screen.ts';

function station(
  model: 'mastiff' | 'meerkat' | 'panther',
  { zoom = 0, speed = 0, steady = false, loss = false, army = false, old = false, recoil = 0, shake = 0 } = {},
  gear: Partial<RoamState> = {},
) {
  const from = falling({ frame: model, side: null }, [4, 2, -8], 0, 0);
  const car = {
    ...from,
    hp: loss ? 0 : 1,
    speed,
    left: 0.24,
    ...(army ? {} : { roam: { contact: 1, grade: [0, 0], ...gear } }),
  };
  const ride = {
    id: car.id,
    ...(army ? {} : { chair: model === 'panther' ? 'gun' : 'wheel', stuck: 0 }),
    close: zoom,
    target: [0, 0, 0],
    marked: null,
    tilt: [-0.52, 0.8],
    boom: old ? [9.5, 1.45, 5.25, 0.055] : [0, 0, 2.48, 0],
  } as RideState;
  const run = { p: { yaw: 0.72, pitch: -0.14 }, t: 7, shake, recoil, vehicles: [car], ride } as unknown as Run;
  setFrame({ run, prefs: { shake: 1, steady }, screen: REF_SCREEN } as unknown as Frame);
  // A higher deck is close above the vehicle. Its floor cannot displace the optic.
  const cam = rideCamera(run, ride, steady, () => 12);
  return { cam, ride, car, run };
}

for (const frame of ['mastiff', 'meerkat', 'panther'] as const) {
  test(`${frame} field and called sights keep the room’s eye, even beneath another deck`, () => {
    for (const army of [false, true]) {
      const { cam, ride, car, run } = station(frame, { army });
      assert.ok(firstPersonGun(ride));
      assert.equal(cam.gunner, car.id);
      assert.deepEqual([cam.x, cam.y, cam.z], [car.x, car.y + ride.boom[2], car.z]);
      const { F } = basis({ ...cam, ...run.p });
      const target = [cam.x + 20 * F[0], cam.y + 20 * F[1], cam.z + 20 * F[2]] as const;
      for (const zoom of [0, 0.5, 1]) {
        const { cam: now } = station(frame, { army, speed: 14, zoom, recoil: 1 }, { windup: 1 });
        const aimed = project(now, basis(now), ...target);
        assert.ok(Math.hypot(aimed.x - 384, aimed.y - 216) < 1e-5);
        assert.deepEqual([now.x, now.y, now.z], [cam.x, cam.y, cam.z]);
        if (zoom) assert.ok(now.fov! < cam.fov!);
      }
      const { cam: steady } = station(frame, { army, steady: true, speed: 10, shake: 1, recoil: 1 }, { jet: 4.85 });
      assert.deepEqual(steady, cam);
      for (const outside of [
        station(frame, { army, loss: true }),
        station(frame, { army, old: true }),
        station(frame, {}, { tumbles: true }),
      ]) {
        assert.equal(outside.cam.gunner, undefined);
        assert.ok(Math.hypot(outside.cam.x - car.x, outside.cam.z - car.z) > 3);
      }
    }
  });
}
