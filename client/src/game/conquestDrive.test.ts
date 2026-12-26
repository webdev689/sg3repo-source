import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controls, hear } from './controls.ts';
import { key, padOf, painted, pointer, shellAt, VIEW } from './shellForTests.ts';
import { touchButtons } from '../mission/scene/touch.ts';
import { withGear } from '../mission/mount.ts';
import type { FieldRun } from './menuState.ts';
import type { VehicleState } from '../rules/vehicles.ts';

function driver() {
  return shellAt(
    'operation',
    {
      conquest: {
        exit: { phase: 'locked' },
        posts: [],
        friends: [],
        armies: [],
        armour: { crews: [], falls: [] },
        use: { does: 'leave', seconds: 0.4, held: 0 },
      },
      ride: { id: 50, boom: [1, 0, 1, 0] },
    } as unknown as Partial<FieldRun>,
    false,
  ).shell;
}

test('the driver can steer, brake, slide, aim and fire at the same time', () => {
  const shell = driver();
  hear(shell, [key('a'), key('s'), key(' '), key('Shift'), key('j'), key('q')], VIEW);
  const keys = controls(shell, null);
  assert.deepEqual([keys.x, keys.z, keys.brake, keys.sprint, keys.fire, keys.aim], [-1, -1, true, true, true, true]);
  assert.ok(!shell.orbitalsOpen);
  const pad = driver();
  const held = controls(pad, padOf([0, 2, 6, 7], [1, -1, -0.7, 0.2]));
  assert.deepEqual([held.x, held.z, held.brake, held.sprint, held.fire, held.aim], [1, 1, true, true, true, true]);
  assert.ok(held.turn < 0 && held.tilt < 0);
  assert.ok(!held.interact);
  assert.ok(controls(pad, padOf([3])).interact);
  assert.ok(!controls(pad, padOf([])).interact);
});

test('the left thumb drives without sliding until the slide control is pressed', () => {
  const shell = driver();
  painted(shell);
  const labels = touchButtons().map((button) => button[4]);
  for (const k of ['brake', 'slide', 'e', 'fire', 'aim']) assert.ok(labels.includes(k), k);
  hear(shell, [pointer('down', 'touch', 60, 310, 0, 1), pointer('move', 'touch', 94, 240, 0, 1)], VIEW);
  const moving = controls(shell, null);
  assert.deepEqual([moving.x, moving.z, moving.sprint], [1, 1, false]);
  hear(shell, [pointer('down', 'touch', 639, 357, 0, 2)], VIEW);
  assert.ok(controls(shell, null).sprint);
});

test('the running gear is shared with the rig without creating a second vehicle or usable door', () => {
  const car = { id: 50 } as VehicleState;
  const gear = { contact: 0.7, arms: 'cannon' };
  const fight = { armour: { crews: [{ id: 50, gear }] } } as unknown as FieldRun['conquest'];
  assert.equal(withGear(car, fight).roam, gear);
  assert.equal(car.roam, undefined);
  assert.equal(withGear(car, undefined), car);
  const other = { ...car, id: 22 };
  assert.equal(withGear(other, fight), other);
});

test('the army walker keeps its pilot controls, independent from the motor pool vehicles', () => {
  const ride = { id: 51, chair: 'wheel', stuck: 0, boom: [7, 0, 4, 0], tilt: [-1, 1], rounds: [120, 240] };
  const car = { id: 51, frame: 'mastiff', roam: { arms: 'machine', sides: [0, 0, 0, 0] } };
  const base = driver().run!;
  const conquest = {
    ...base.conquest,
    armour: { crews: [{ id: 51, pad: 0, side: 'ours' }], falls: [] },
    use: null,
  };
  const pilot = () =>
    shellAt('operation', { ...base, conquest, ride, vehicles: [car] } as unknown as Partial<FieldRun>, false).shell;
  const shell = pilot();
  painted(shell);
  const labels = touchButtons().map((button) => button[0]);
  for (const key of ['BOOST', 'BRACE', 'RUN', 'FIRE', 'AIM', 'OUT']) assert.ok(labels.includes(key));
  assert.ok(!labels.includes('BRAKE') && !labels.includes('SLIDE'));
  hear(shell, [key(' '), key('j'), key('q')], VIEW);
  assert.deepEqual(shell.take().acts, ['jump']);
  const keys = controls(shell, null);
  assert.deepEqual([keys.brake, keys.fire, keys.aim], [false, true, true]);
  hear(shell, [key('c')], VIEW);
  assert.ok(controls(shell, null).brake);
  const pad = pilot();
  const thrust = controls(pad, padOf([0, 7, 10], [-1, -1]));
  assert.deepEqual(pad.take().acts, ['jump']);
  assert.deepEqual([thrust.x, thrust.z, thrust.sprint, thrust.brake, thrust.fire], [-1, 1, true, false, true]);
  assert.ok(controls(pad, padOf([1])).brake);
});
