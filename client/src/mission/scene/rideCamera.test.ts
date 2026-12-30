import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Mission, missionFrom } from '../../rules/mission.ts';
import type { RideState, RoamState } from '../../rules/vehicles.ts';
import { basis, project } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { rideCamera, roadDrop } from './rideCamera.ts';
import { gunned, MASTIFF_STRIDE, mountOf } from '../mount.ts';
import { roadGround } from '../vehicles/road.ts';
import { falling } from '../vehicles/rounds.ts';
import { REF_SCREEN } from './screen.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);

/** The chase a second in, the turret turned and tilted, and aimed or not. */
function riding(held: Parameters<Mission['tick']>[0]) {
  const mission = missionFrom(MODULE);
  const file = { version: 3, alias: 'Kestrel', save: 'chase', starter: 'Crimson', rescueDone: true };
  mission.make(file, { assist: false, story: false, steady: true }, 1847);
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 60; i++) mission.tick(held);
  const run = mission.state() as unknown as Run;
  setFrame({ run, prefs: { shake: 0 }, screen: REF_SCREEN } as unknown as Frame);
  return run;
}

const hung = (run: Run) => rideCamera(run, mountOf(run)!, true, (x, z) => roadGround(run.pursuit!.road, x, z));

for (const held of [{}, { turn: 0.4, tilt: 1 }, { turn: -0.5, tilt: -1, aim: true }, { tilt: 1, aim: true }])
  test(`the roof sight is on the exact ray the rules fire along, held ${JSON.stringify(held)}`, () => {
    const run = riding(held),
      cam = hung(run);
    const chase = run.pursuit!;
    const car = run.vehicles!.find((v) => v.id === chase.ride)!;
    assert.deepEqual([cam.x, cam.z], [car.x, car.z]);
    assert.ok(Math.abs(cam.y - car.y - 2.679) < 1e-6);
    for (const key of ['x', 'y', 'z'] as const) assert.ok(Math.abs(cam[key] - run.p[key]) < 1e-6);
    const mark = project(cam, basis(cam), ...chase.target);
    assert.ok(mark.depth > 0 && Math.hypot(mark.x - 384, mark.y - 216) < 1e-3);
  });

test('the chase turns on the roof optic between ticks and steps outside after defeat', () => {
  const run = riding({});
  const mount = mountOf(run)!;
  assert.ok(gunned(mount));
  const ride = run.vehicles!.find((car) => car.id === mount.id)!;
  const eye = hung(run);
  assert.equal(eye.gunner, mount.id);
  assert.deepEqual([eye.x, eye.z], [ride.x, ride.z]);
  for (const [yaw, pitch] of [
    [-0.04, 0.8],
    [0.02, -0.52],
    [0.06, 0],
  ] as const) {
    const cam = hung({ ...run, p: { ...run.p, yaw: run.p.yaw + yaw, pitch } });
    assert.deepEqual([cam.x, cam.y, cam.z], [eye.x, eye.y, eye.z]);
    assert.equal(cam.yaw, run.p.yaw + yaw);
  }
  for (const after of [
    { ...run, dead: 1 },
    { ...run, vehicles: [{ ...ride, wrecked: run.t }] },
  ]) {
    const cam = hung(after);
    assert.equal(cam.gunner, undefined);
    assert.ok(Math.hypot(cam.x - ride.x, cam.z - ride.z) > 4);
  }
});

/** Hold the chassis and sight still to isolate the response of the camera. */
function mastiff(roam: Partial<RoamState> = {}, { speed = 0, step = 0.1, close = 0, shake = 1, steady = false } = {}) {
  const base = falling({ frame: 'mastiff', side: null }, [4, 2, -8], 0, 0);
  const car = { ...base, speed, left: (step * MASTIFF_STRIDE) / 2, roam: { contact: 1, ...roam } };
  const ride: RideState = {
    id: car.id,
    chair: 'wheel',
    close,
    stuck: 0,
    target: [0, 0, 0],
    marked: null,
    tilt: [-0.52, 0.8],
    boom: [9.5, 1.45, 5.25, 0.055],
  };
  const run = { p: { yaw: 0.72, pitch: -0.14 }, t: 7, shake: 0, vehicles: [car], ride } as unknown as Run;
  setFrame({ run, prefs: { shake, steady }, screen: REF_SCREEN } as unknown as Frame);
  return rideCamera(run, ride, steady, () => 0);
}

test('Mastiff steps alternate, strengthen with speed and stop shaking the eye in flight or down the sights', () => {
  const walking = mastiff({}, { speed: 6.5 });
  const running = mastiff({}, { speed: 10 });
  assert.ok(Math.abs(running.roll!) > 2 * Math.abs(walking.roll!));
  assert.ok(running.fov! > walking.fov!);
  assert.ok(Math.abs(mastiff({}, { speed: 10, step: 1.1 }).roll! + running.roll!) < 1e-8);
  assert.equal(mastiff({}, { speed: 10, shake: 0.5 }).roll, running.roll! / 2);
  assert.equal(mastiff({ contact: 0 }, { speed: 10 }).roll, 0);
  assert.deepEqual(mastiff({}, { close: 1, speed: 10 }), mastiff({}, { close: 1 }));
});

test('the Mastiff pulls back at ignition, settles after landing and always keeps the same sight ray', () => {
  const rest = mastiff();
  const crouch = mastiff({ windup: 1 });
  const up = mastiff({ jet: 4.85, contact: 0, vy: 9 });
  const down = mastiff({ impact: 0.9, settle: 0.9 });
  assert.ok(crouch.fov! < rest.fov! && up.fov! > rest.fov!);
  assert.ok(up.z > rest.z && down.z < rest.z && down.fov! < rest.fov!);
  assert.deepEqual(mastiff({ jet: 3, impact: 0 }), rest);
  const { F: forward } = basis(rest);
  for (const view of [crouch, up, down, mastiff({}, { speed: 10 })]) {
    const aim = project(
      view,
      basis(view),
      rest.x + 10 * forward[0],
      rest.y + 10 * forward[1],
      rest.z + 10 * forward[2],
    );
    assert.ok(Math.hypot(aim.x - 384, aim.y - 216) < 1e-6);
  }
  for (const roam of [{ windup: 1 }, { jet: 4.85, contact: 0 }, { impact: 0.9, settle: 0.9 }]) {
    assert.deepEqual(mastiff(roam, { speed: 10, steady: true }), rest);
    assert.deepEqual(mastiff(roam, { speed: 10, shake: 0 }), rest);
  }
});

test('a softer landing rocks the eye less, and as smoothly from the moment it touches', () => {
  const rest = mastiff();
  const falls = (hard: number) =>
    [1, 0.9, 0.8, 0.6].map((settle) => mastiff({ impact: hard * settle, settle }).fov! - rest.fov!);
  const [full, soft] = [falls(1), falls(0.6)];
  assert.equal(soft[0], 0);
  full.forEach((fall, i) => assert.ok(Math.abs(soft[i]! - fall * 0.6) < 1e-9));
  const touches = mastiff({ impact: 0.6, settle: 1 }, { speed: 10 });
  assert.ok(Math.abs(touches.roll!) < 1e-9, 'no step shakes it until the legs have settled');
});

test('what hits a ride shakes the view at a quarter of the full strength, in a called vehicle and in the chase', () => {
  const car = { ...falling({ frame: 'mastiff', side: null }, [4, 2, -8], 0, 0), speed: 0 };
  const seat = { id: car.id, chair: 'wheel', close: 0, stuck: 0, target: [0, 0, 0], marked: null, tilt: [-0.52, 0.8] };
  const gun = { ...seat, boom: [9.5, 1.45, 5.25, 0.055] } as unknown as RideState;
  const chase = riding({});
  const runs: [Run, RideState][] = [
    [{ p: { yaw: 0.72, pitch: -0.14 }, vehicles: [car], ride: gun } as unknown as Run, gun],
    [{ ...chase, recoil: 0, vehicles: chase.vehicles!.map((each) => ({ ...each, speed: 0 })) }, mountOf(chase)!],
  ];
  for (const [run, mount] of runs) {
    setFrame({ run, prefs: { shake: 1 }, screen: REF_SCREEN } as unknown as Frame);
    const yaw = (shake: number, t: number) => rideCamera({ ...run, shake, t }, mount, false, () => 0).yaw;
    const most = Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(yaw(1, i / 100) - yaw(0, i / 100))));
    // The two waves of the shake reach 0.05 radians together at the full strength.
    assert.ok(most > 0.01 && most <= 0.0125, String(most));
  }
});

test('the chase camera clears the deck until the last panel comes to rest', () => {
  const run = riding({});
  const chase = run.pursuit!;
  const deck = chase.hazards!.find((h) => h.kind === 'support')!;
  const eye = { x: deck.x, z: deck.z - 8, y: deck.y + 3 };
  const end = { x: deck.x, z: deck.z, y: deck.y + 5.9 };
  const drop = roadDrop(run, eye, end);
  assert.ok(Math.abs(drop - 1.56) < 1e-6);
  const falling = { ...chase, hazards: [{ ...deck, broken: run.t }] };
  const later = (s: number) => roadDrop({ pursuit: falling, t: run.t + s }, eye, end);
  assert.equal(later(0.55), drop);
  assert.ok(later(0.86) > 0 && later(0.86) < drop);
  assert.equal(later(1.2), 0);
  assert.equal(roadDrop(run, { ...eye, z: deck.z - 26 }, { ...end, z: deck.z - 18 }), 0);
  assert.equal(roadDrop(run, { ...eye, x: deck.x - 65 }, { ...end, x: deck.x - 65 }), 0);
});

test('a roof hit moves the glass but leaves the aim ray on the local look', () => {
  const run = riding({ turn: 0.21, tilt: 0.1 });
  setFrame({ run, prefs: { shake: 1 }, screen: REF_SCREEN } as unknown as Frame);
  const hit = rideCamera({ ...run, shake: 1 }, mountOf(run)!, false, () => 0);
  assert.notEqual(hit.yaw, run.p.yaw);
  assert.deepEqual(hit.look, [run.p.yaw, run.p.pitch]);
  const { F } = basis({ ...hit, yaw: run.p.yaw, pitch: run.p.pitch });
  for (const [i, key] of (['x', 'y', 'z'] as const).entries())
    assert.ok(Math.abs(hit.focus![i]! - hit[key] - F[i]! * 30) < 1e-6);
  const zoom = rideCamera({ ...run, shake: 1 }, { ...mountOf(run)!, close: 1 }, false, () => 0);
  assert.equal(zoom.yaw, run.p.yaw);
  assert.equal(zoom.pitch, run.p.pitch);
});
