import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Mission, missionFrom } from '../../rules/mission.ts';
import { basis, project } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { rideCamera } from './rideCamera.ts';
import { mountOf } from '../mount.ts';
import { roadY } from '../vehicles/road.ts';
import { REF_SCREEN } from './screen.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);

/** The chase a second in, the turret turned and tilted, and aimed or not. */
function riding(held: Parameters<Mission['tick']>[0]) {
  const mission = missionFrom(MODULE);
  const file = { version: 3, alias: 'Kestrel', save: 'chase', starter: 'Crimson', rescueDone: true, tags: 5 };
  mission.make(file, { assist: false, story: false, steady: true }, 1847);
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 60; i++) mission.tick(held);
  const run = mission.state() as unknown as Run;
  setFrame({ run, prefs: { shake: 0 }, screen: REF_SCREEN } as unknown as Frame);
  return run;
}

const hung = (run: Run) => rideCamera(run, mountOf(run)!, true, (_x, z) => roadY(run.pursuit!.road, z));

for (const held of [{}, { turn: 0.4, tilt: 0.3 }, { turn: -0.5, tilt: -0.4, aim: true }])
  test(`the eye hangs where the rules shoot from, held ${JSON.stringify(held)}`, () => {
    const run = riding(held),
      cam = hung(run);
    for (const key of ['x', 'y', 'z'] as const)
      assert.ok(Math.abs(cam[key] - run.p[key]) < 1e-6, `${key} ${cam[key]} against ${run.p[key]}`);
  });

test('a look the rules have yet to see leaves the hull where it was on the screen', () => {
  const run = riding({});
  const ride = run.vehicles!.find((car) => car.id === run.pursuit!.ride)!;
  const across = (yaw: number) => {
    const cam = hung({ ...run, p: { ...run.p, yaw: run.p.yaw + yaw } });
    return project(cam, basis(cam), ride.x, ride.y + 2.5, ride.z).x;
  };
  for (const yaw of [-0.04, 0.02, 0.06]) assert.ok(Math.abs(across(yaw) - across(0)) < 0.5, `${across(yaw)}`);
});
