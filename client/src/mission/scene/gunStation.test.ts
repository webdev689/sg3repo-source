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
      // Steady also disables the independent elbow response on the Mastiff.
      assert.deepEqual(steady, frame === 'mastiff' ? { ...cam, mountMotion: 0 } : cam);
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

function outside(run: Run, ride: RideState, solids: unknown[] = []) {
  const field = { solids, height: () => 0, stands: () => true };
  setFrame({ run, field, vehicleThirdPerson: true, prefs: {}, screen: REF_SCREEN } as unknown as Frame);
  return rideCamera(run, ride, true, () => 0);
}

test('the exterior gun camera keeps the optical sight ray and the room range through traverse and zoom', () => {
  for (const frame of ['panther', 'mastiff', 'meerkat'] as const) {
    for (const army of [false, true]) {
      const { cam, ride, run } = station(frame, { army });
      assert.ok(firstPersonGun(ride));
      const { F } = basis(cam);
      const snapshots = [6, 30, 130].map((range) => {
        const target = [cam.x + range * F[0], cam.y + range * F[1], cam.z + range * F[2]] as const;
        const wide = outside(run, { ...ride, target });
        assert.equal(wide.gunner, undefined);
        assert.ok(wide.focus);
        assert.ok(Math.hypot(wide.x - cam.x, wide.z - cam.z) > 7);
        for (const close of [0, 0.5, 1]) {
          const third = outside(run, { ...ride, close, target });
          assert.deepEqual([third.x, third.y, third.z], [wide.x, wide.y, wide.z]);
          assert.deepEqual(third.focus, wide.focus);
          if (close) assert.ok(third.fov! < wide.fov!);
          const pin = project(third, basis(third), ...wide.focus);
          const hit = project(third, basis(third), ...target);
          assert.ok(Math.hypot(pin.x - hit.x, pin.y - hit.y) < 1e-6);
          assert.ok(pin.y > 80 && pin.y < 340);
        }
        const turning = { ...run, p: { ...run.p, yaw: run.p.yaw + 0.14 } };
        const next = outside(turning, { ...ride, target });
        assert.ok(next.focus);
        const direction = basis({ ...cam, yaw: turning.p.yaw }).F;
        assert.ok(Math.abs(next.focus[0] - cam.x - range * direction[0]) < 1e-6);
        return [wide.x, wide.y, wide.z, wide.yaw, wide.pitch];
      });
      assert.deepEqual(snapshots[0], snapshots[1]);
      assert.deepEqual(snapshots[0], snapshots[2]);
      assert.deepEqual(station(frame, { army }).cam, cam, 'leaving the mode restores the optic');
    }
  }
});

test('a rear wall shortens the gun boom and a low bridge restores the optic rather than exposing the deck', () => {
  const { ride, run, car } = station('mastiff');
  const level = { ...run, p: { ...run.p, yaw: 0, pitch: 0 } };
  const free = outside(level, ride);
  const wall = { x: car.x, y: car.y + 5, z: car.z + 8, w: 10, d: 0.15, h: 12, yaw: 0 };
  const near = outside(level, ride, [wall]);
  assert.ok(near.focus && near.z < wall.z - wall.d / 2 && near.z > car.z + 5);
  for (const stop of [
    { ...wall, z: car.z + 2 },
    { ...wall, z: car.z, y: car.y + 2.9, h: 0.25, d: 10 },
  ]) {
    const safe = outside(level, ride, [stop]);
    assert.equal(safe.gunner, car.id);
    assert.equal(safe.focus, undefined);
    assert.equal(safe.z, car.z);
  }
  assert.deepEqual(outside(level, ride), free);
});

test('the playable chase can show the hull while the departure film still ends at the scripted optic', () => {
  const { ride, run } = station('panther', { army: true, old: true });
  const chase = { ...run, step: 'chase', pursuit: { ...ride, ride: ride.id } } as unknown as Run;
  for (const step of ['chase', 'tank', 'depart'] as const) {
    const shown = { ...chase, step };
    setFrame({ run: shown, prefs: {}, vehicleThirdPerson: true, screen: REF_SCREEN } as unknown as Frame);
    const cam = rideCamera(shown, ride, true, () => 0);
    if (step === 'depart') assert.equal(cam.gunner, ride.id);
    else assert.ok(cam.focus && cam.gunner === undefined);
  }
});
