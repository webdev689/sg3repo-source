import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionEnemy } from '../../rules/enemies.ts';
import type { Host, Particle, Player } from '../run.ts';
import { latticeMotion, trackLattice } from './latticeMotion.ts';
import { entryPose } from './scare.ts';

const p = { x: -8, z: 0 } as Player;
function actor(t: number, x = 0, z = 0, kind: 'husk' | 'skitter' = 'husk') {
  return { id: 3, kind, x, z, t, hp: 2, hurt: 0, status: 'walk', age: t } as Host & MissionEnemy;
}
function tick(fx: Particle[], e: MissionEnemy, clear = false, t = e.t) {
  const next: Particle[] = [];
  trackLattice(fx, next, { t, host: [e] }, clear);
  return next;
}

test('Husks and Skitterlings turn with their path and camera through all eight native rows without restarting', () => {
  for (const kind of ['husk', 'skitter'] as const) {
    let e = actor(0, 0, 0, kind);
    let fx = tick([], e);
    assert.equal(entryPose(e, 0, { fx, p }).dir, 6, 'face the pilot until the first displacement');
    for (let dir = 0; dir < 8; dir++) {
      const angle = (dir * Math.PI) / 4;
      e = actor(e.t + 0.2, e.x + Math.sin(angle) * 0.25, e.z + Math.cos(angle) * 0.25, kind);
      fx = tick(fx, e);
      for (const turn of [0, 2, -3]) {
        const pose = entryPose(e, (turn * Math.PI) / 4, { fx, p });
        assert.equal(pose.dir, (dir + turn + 8) % 8);
        assert.equal(pose.act, 'walk');
        assert.equal(pose.age, e.age);
      }
    }
  }
});

test('a short stop preserves the stride, sustained rest selects idle, and a resumed step responds immediately', () => {
  let fx = tick(tick([], actor(1)), actor(1.05, 0.2));
  const held = actor(1.15, 0.2001);
  for (let repeat = 0; repeat < 10; repeat++) {
    fx = tick(fx, held);
    assert.deepEqual(entryPose(held, 0, { fx, p }), { act: 'walk', dir: 2, age: held.age, x: held.x });
  }
  const resting = actor(1.4, 0.2);
  fx = tick(fx, resting);
  const idle = entryPose(resting, 0, { fx, p });
  assert.equal(idle.act, 'idle');
  assert.ok(Math.abs(idle.age - 0.23) < 1e-8);
  const resume = actor(1.5, 0.2, -0.1);
  fx = tick(fx, resume);
  assert.deepEqual(entryPose(resume, 0, { fx, p }), { act: 'walk', dir: 4, age: resume.age, x: resume.x });
});

test('a stationary spawn can idle, with no stale phase or direction across resets or replacement', () => {
  const e = actor(2.5);
  const fx = tick(tick([], actor(2)), e);
  assert.equal(entryPose(e, 0, { fx, p }).act, 'idle');
  for (const reset of [
    tick(fx, e, true),
    tick(fx, e, false, 1),
    tick(fx, actor(1), false, 3),
    tick(fx, actor(3, 0, 0, 'skitter')),
  ]) {
    assert.equal(entryPose(e, 0, { fx: reset, p }).act, 'walk');
  }
  trackLattice(fx, fx, { t: 3, host: [] }, false);
  assert.equal(latticeMotion(fx, e.id), undefined);
});

test('rest never overrides wounds, deaths, attacks, or the staged entrance and stumble', () => {
  const e = actor(1, -2);
  const run = { p, fx: tick(tick([], actor(0, -2)), e) };
  const pose = (change: Partial<Host>) => entryPose({ ...e, ...change }, 0, run);
  assert.equal(pose({}).act, 'idle');
  assert.equal(pose({ hurt: 0.1 }).act, 'hit');
  assert.equal(pose({ hp: 0, status: 'death', hurt: 0.1 }).act, 'death');
  assert.equal(pose({ status: 'attack', age: 0.33 }).age, 0.33);
  assert.ok(pose({ contact: 'scout' }).dir < 0);
  assert.ok(pose({ contact: 'vent' }).dir > 0);
  assert.equal(pose({ contact: 'rush', stumble: 1 }).act, 'attack');
  const rush = actor(1.1, -1.8);
  const turn = entryPose({ ...rush, contact: 'rush' }, 0, { p, fx: tick(run.fx, rush) });
  assert.equal(turn.dir, 2);
  assert.equal(turn.age, rush.t * 1.49 + rush.id * 0.182);
});
