import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barrelWay, Rotor, sideFrom } from './ordnanceView.ts';

test('turning in place keeps the same side of a teammate in view', () => {
  const eye = { x: 1, z: 3, yaw: 0.4 };
  assert.equal(sideFrom(eye, 4, 0), Math.PI / 4);
  assert.equal(sideFrom({ ...eye, yaw: 0 }, 4, 0), Math.PI / 4);
  assert.equal(sideFrom(eye, 1, 3), eye.yaw);
});

test('a side view reads the barrel slope and a foreshortened view uses the heading', () => {
  const way = barrelWay(0, 0, { yaw: Math.PI / 2, pitch: 0 }, [3, 4, -2], [0, 0, -2]);
  assert.ok(Math.abs(way[0] - 0.6) < 1e-6);
  assert.ok(Math.abs(way[1] - 0.8) < 1e-6);
  const up = barrelWay(1, 1, { yaw: 1, pitch: 0.2 }, [1, 1, 0], [1, 1, 0]);
  assert.equal(up[1], Math.sin(0.2));
  assert.ok(Math.abs(Math.hypot(...up) - 1) < 1e-6);
});

test('an off-axis flame keeps the same heading when the viewer turns', () => {
  const yaw = Math.PI / 9;
  const actor = { yaw, pitch: 0 };
  for (const camera of [-0.2, 0, 0.4]) {
    const rear = [Math.cos(camera), 0, Math.sin(camera)] as const;
    const way = barrelWay(camera, Math.PI / 4, actor, [0, 0, 0], rear);
    assert.ok(Math.abs(Math.atan2(way[0], -way[2]) - yaw) < 1e-6);
  }
});

test('two gunners count separate shots and a repeated snapshot does not advance the rotor', () => {
  const one = new Rotor();
  const two = new Rotor();
  const shot = (born: number) =>
    ({ gun: 'Gatling', action: 'fire', trace: { born, kind: 'Gatling' } }) as Parameters<Rotor['sample']>[0];
  const first = one.sample(shot(1), 1);
  assert.equal(one.sample(shot(1), 1.1), first);
  assert.equal(one.sample(shot(1.12), 1.13), first - 1);
  assert.equal(two.sample(shot(1.12), 1.13), first);
  assert.equal(one.sample({ ...shot(1.12), action: 'reload' }, 1.2), first);
  assert.equal(one.sample(shot(4), 4), first);
});
