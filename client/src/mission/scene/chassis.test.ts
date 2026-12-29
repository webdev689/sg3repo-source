import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RideState } from '../../rules/vehicles.ts';
import { basis, project } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { falling } from '../vehicles/rounds.ts';
import { setFrame, type Frame } from './frame.ts';
import { rideCamera } from './rideCamera.ts';
import { REF_SCREEN } from './screen.ts';

for (const frame of ['panther', 'meerkat'] as const) {
  const at = (
    roll: number,
    pitch: number,
    { steady = false, shake = 1, close = 0, contact = 1, slope = false, field = false } = {},
  ) => {
    const hull = falling({ frame, side: null }, [4, 2, -8], 0, 0);
    const gear = {
      contact,
      springs: frame === 'panther' ? [0, 0, 0, 0] : (Array(10).fill(0) as number[]),
      grade: slope ? [pitch, roll] : [0, 0],
    };
    const ride: RideState = {
      id: hull.id,
      ...(!field && { chair: 'gun' as const, stuck: 0 }),
      close,
      target: [0, 0, 0],
      marked: null,
      tilt: [-0.52, 0.8],
      boom: [9.5, 1.45, 5.25, 0.055],
    };
    const run = {
      p: { yaw: 0.78, pitch: -0.12 },
      t: 4,
      shake: 0,
      recoil: 0,
      vehicles: [{ ...hull, roll, pitch, ...(!field && { roam: gear }) }],
      ...(field && { conquest: { armour: { crews: [{ id: hull.id, gear }] } } }),
      ride,
    } as unknown as Run;
    setFrame({ run, prefs: { steady, shake }, screen: REF_SCREEN } as unknown as Frame);
    return rideCamera(run, ride, steady, () => 0);
  };
  test(frame + ' feels the suspension through the boom while the sight ray stays fixed', () => {
    for (const field of [false, true]) {
      const idle = at(0, 0, { field });
      const load = at(0.075, -0.05, { field });
      const { F } = basis(idle);
      assert.ok(load.roll! > 0 && load.roll! <= 0.009);
      assert.ok(load.fov! < idle.fov!);
      assert.equal(at(0.075, -0.05, { field, shake: 0.5 }).roll, load.roll! / 2);
      const p = project(load, basis(load), idle.x + F[0] * 28, idle.y + F[1] * 28, idle.z + F[2] * 28);
      assert.ok(Math.hypot(p.x - 384, p.y - 216) < 1e-6);
      for (const choice of [{ steady: true }, { shake: 0 }, { contact: 0 }, { close: 1 }, { slope: true }])
        assert.deepEqual(at(0.075, -0.05, { field, ...choice }), at(0, 0, { field, ...choice }));
    }
  });
}

test('driver and passenger views respect zero shake and Steady under braking and cornering', () => {
  let id = 40;
  function view(frame: 'panther' | 'meerkat', shake: number, steady: boolean, loaded: boolean) {
    const hull = falling({ frame, side: null }, [0, 0, 0], 0, 0);
    const ride: RideState = {
      id: ++id,
      chair: frame === 'panther' ? 'wheel' : 'left',
      tilt: [-0.5, 0.8],
      orbit: 0,
      stuck: 0,
    };
    const gear = { contact: 1, grade: [0, 0], springs: [0, 0, 0, 0], felt: loaded ? [-15, 10] : [0, 0] };
    const car = { ...hull, id, speed: 12, roam: gear };
    const sample = (t: number) => {
      const run = { p: { yaw: 0, pitch: 0 }, t, shake: 0, recoil: 0, ride, vehicles: [car] } as unknown as Run;
      setFrame({ run, prefs: { shake, steady }, screen: REF_SCREEN } as unknown as Frame);
      return rideCamera(run, ride, steady, () => 0);
    };
    sample(0);
    return sample(0.1);
  }
  for (const frame of ['panther', 'meerkat'] as const) {
    const idle = view(frame, 1, false, false);
    const loaded = view(frame, 1, false, true);
    assert.ok(loaded.roll! > 0 && loaded.z < idle.z);
    assert.deepEqual(view(frame, 0, false, true), idle);
    assert.deepEqual(view(frame, 1, true, true), idle);
    assert.equal(view(frame, 0.5, false, true).roll, loaded.roll! / 2);
  }
});
