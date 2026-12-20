import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom } from '../../rules/mission.ts';
import { socketPoint } from '../crew/fieldPlayer.ts';
import { scale } from '../crew/fieldPose.ts';
import { basis, project } from '../render/geometry.ts';
import type { Host, Run } from '../run.ts';
import { aimPoint } from './aimPoint.ts';
import type { Frame } from './frame.ts';
import { FollowCamera } from './perspective.ts';
import { confirmed } from './signals.ts';

const wasm = new WebAssembly.Module(readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)));

test('the shoulder sight converges at the room shot, including targets shielded by cover', () => {
  for (const [save, yaw, pitch, feedback] of [
    ['breach', 0, -0.1, ''], // sealed pressure door
    ['survivors', 0, -0.1, ''], // slope through a turn
    ['vault', 0, 0.03, ''], // vault gate
    ['vault', Math.atan2(-5.88, 15), -0.045, 'hit'], // pressure cell
    ['pad', Math.atan2(-10.6, 24), 0, ''], // intact cover in front of a soldier
    ['pad', Math.atan2(5.4, 28), -0.008, 'hit'],
    ['pad', Math.atan2(-3.3, 30), 0, 'kill'],
  ] as const) {
    const room = missionFrom(wasm);
    room.make(
      { version: 3, alias: 'Pilot', save, starter: 'Crimson' },
      { assist: false, story: false, steady: false },
      1847,
    );
    room.tick({ acts: ['begin'] });
    for (let i = 0; i < 180 && !room.events().some((e) => e.kind === 'scene' && e.step === save); i++) room.tick();
    room.tick({ look: [yaw, pitch], aim: true });
    const before = room.state()!;
    assert.equal(before.step, save);
    const [x, y, z] = aimPoint(before as unknown as Run);
    room.tick({ aim: true, fire: true });
    const after = room.state()!;
    const shot = after.trace;
    assert.ok(shot?.impact);
    assert.ok(Math.hypot(shot.x - x, shot.y - y, shot.z - z) < 0.001, save);
    assert.equal(confirmed(after as unknown as Run), feedback);
    const [u, v, w] = aimPoint(after as unknown as Run);
    assert.ok(Math.hypot(shot.x - u, shot.y - v, shot.z - w) < 0.001, 'impact stays centred through the flash');
    for (const aim of [0, 0.5, 1]) {
      const frame = {
        run: { ...before, aim },
        prefs: before.options,
        profile: before.profile,
        thirdPerson: true,
      } as unknown as Frame;
      const lens = new FollowCamera().view(frame.run.p, frame);
      assert.notEqual(lens, frame.run.p);
      const p = frame.run.p;
      const base = p.motion?.height ?? 0;
      // Native standing Claret, rear-facing muzzle. The room uses its own
      // sight ray, independent of where the source actor puts this texel.
      const muzzle = socketPoint(p, base, lens.yaw, [55, 20]);
      assert.ok(Math.abs(Math.hypot(muzzle[0] - p.x, muzzle[2] - p.z) - 7.5 * scale) < 1e-8);
      assert.ok(Math.abs(muzzle[1] - base - 52.5 * scale) < 1e-8);
      for (const [width, height] of [
        [768, 432],
        [960, 432],
        [768, 576],
        [1100, 432],
      ] as const) {
        const hit = project(lens, basis(lens), shot.x, shot.y, shot.z, width, height);
        const front = project(lens, basis(lens), ...muzzle, width, height);
        assert.ok(front.depth > 0 && front.depth < hit.depth, 'the sprite socket precedes the impact');
        const along = (s: number) =>
          project(
            lens,
            basis(lens),
            muzzle[0] + s * (shot.x - muzzle[0]),
            muzzle[1] + s * (shot.y - muzzle[1]),
            muzzle[2] + s * (shot.z - muzzle[2]),
            width,
            height,
          );
        const mid = along(0.5);
        const dx = hit.x - front.x,
          dy = hit.y - front.y;
        assert.ok(Math.abs((mid.x - front.x) * dy - (mid.y - front.y) * dx) < 0.001);
        assert.ok(Math.hypot(hit.x - mid.x, hit.y - mid.y) < Math.hypot(dx, dy));
        assert.ok(Math.hypot(hit.x - width / 2, hit.y - height / 2) < 0.001);
      }
    }
  }
});

test('the impact hold ends when looking away or when its exposure expires', () => {
  const run = {
    step: 'pad',
    t: 2,
    action: 'fire',
    p: { x: 0, y: 1.6, z: -89, yaw: 0, pitch: 0 },
    trace: { x: 0, y: 1.6, z: -92, born: 2, impact: true },
  } as Run;
  assert.deepEqual(aimPoint(run), [0, 1.6, -92]);
  run.p.yaw = Math.PI / 2;
  assert.equal(aimPoint(run)[0], 60);
  run.p.yaw = 0;
  run.t = 2.15;
  assert.deepEqual(aimPoint(run), [0, 1.6, -149]);
});

test('the assist margin changes only sight depth and ignores hidden or dead targets', () => {
  const enemy = { x: 0.28, z: -99, kind: 'soldier', hp: 3, t: 0 } as Host;
  const run = {
    step: 'pad',
    p: { x: 0, y: 1.6, z: -89, yaw: 0, pitch: 0 },
    host: [{ ...enemy, x: 0, z: -93, t: -1 }, { ...enemy, x: 0, z: -95, hp: 0 }, enemy],
  } as Run;
  assert.deepEqual(aimPoint(run, false), [0, 1.6, -149]);
  assert.deepEqual(aimPoint(run, true), [0, 1.6, -99]);
});

test('a downward sight follows the excavated ground and a pod only after it surfaces', () => {
  const run = {
    step: 'pad',
    t: 3,
    p: { x: 0, y: 1.6, z: -89, yaw: 0, pitch: Math.atan(-0.4) },
    craters: [{ x: 0, z: -93, radius: 2, depth: 0.55 }],
    brood: [{ x: 0, z: -92, born: 2.97, cancelled: null, hatched: null }],
  } as Run;
  const [, y, z] = aimPoint(run);
  assert.ok(y < 0 && z < -93);
  run.t += 0.2;
  assert.equal(aimPoint(run)[2], -92);
});
