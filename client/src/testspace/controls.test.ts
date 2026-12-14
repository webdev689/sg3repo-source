import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import { Controls } from './controls.ts';

const key = (code: string, down: boolean, repeat = false): InputEvent => ({ kind: 'key', code, key: '', down, repeat });
const move = (across: number, down: number): InputEvent => ({ kind: 'move', x: 0, y: 0, dx: across, dy: down });

test('a click while the pointer is free locks it and fires nothing', () => {
  const controls = new Controls();
  assert.equal(controls.heard([{ kind: 'button', button: 0, down: true }], 0), true);
  assert.equal(controls.held().blaster, false);
  controls.heard(
    [
      { kind: 'lock', held: true },
      { kind: 'button', button: 0, down: true },
    ],
    0,
  );
  assert.equal(controls.held().blaster, true);
});

test('the keys hold their axes and the gear key toggles the gear, a repeat not', () => {
  const controls = new Controls();
  controls.heard([key('KeyW', true), key('KeyA', true), key('KeyQ', true), key('ShiftLeft', true)], 0);
  const held = controls.held();
  assert.deepEqual([held.forward, held.strafe, held.roll, held.boost], [1, -1, -1, true]);
  assert.equal(held.gear, true);
  controls.heard([key('KeyG', true), key('KeyG', true, true), key('KeyG', false)], 0);
  assert.equal(controls.held().gear, false);
  controls.heard([{ kind: 'blur' }], 0);
  assert.equal(controls.held().forward, 0);
});

test('the locked mouse pushes the stick, up for nose up, and it drifts back as the mouse rests', () => {
  const controls = new Controls();
  controls.heard([move(18, -18)], 0);
  assert.deepEqual([controls.held().yaw, controls.held().pitch], [0, 0]);
  controls.heard([{ kind: 'lock', held: true }, move(18, -18)], 0);
  assert.deepEqual([controls.held().yaw, controls.held().pitch], [0.4, 0.4]);
  controls.heard([move(1000, 0)], 0);
  assert.equal(controls.held().yaw, 1);
  for (let frame = 0; frame < 15; frame++) controls.heard([], 1 / 60);
  assert.ok(Math.abs(controls.held().yaw) < 0.05, 'mostly back in a quarter second');
});
