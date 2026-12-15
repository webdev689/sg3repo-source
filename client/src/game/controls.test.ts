import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent, Pad } from '../platform/input.ts';
import { IDLE } from '../rules/combat.ts';
import { HeldControls } from './controls.ts';

/** The controls pushed `sideways` and `forward`, looking north, with nothing else held. */
const pushed = (sideways: number, forward: number) => ({
  forward,
  sideways,
  yaw: 0,
  run: false,
  crouch: false,
  jump: false,
  arms: IDLE,
});

const key = (code: string, down: boolean): InputEvent => ({ kind: 'key', code, key: '', down, repeat: false });
const stick = (x: number, y: number): Pad => ({ standard: true, buttons: [], axes: [x, y] });

test('keys push the body by where they sit, held until let go, and none once the page loses the keyboard', () => {
  const controls = new HeldControls();
  controls.heard([key('KeyW', true), key('ArrowRight', true), key('KeyQ', true)]);
  assert.deepEqual(controls.now(null), pushed(1, 1));
  controls.heard([key('KeyW', false), key('KeyD', true)]);
  assert.deepEqual(controls.now(null), pushed(1, 0), 'two keys the same way push no harder than one');
  controls.heard([{ kind: 'blur' }]);
  assert.deepEqual(controls.now(null), pushed(0, 0));
});

test('the left stick pushes up when pushed away, past a dead zone, on a standard pad only', () => {
  const controls = new HeldControls();
  assert.deepEqual(controls.now(stick(0.5, -0.5)), pushed(0.5, 0.5));
  assert.deepEqual(controls.now(stick(0.1, 0.05)), pushed(0, 0));
  assert.deepEqual(controls.now({ ...stick(1, 1), standard: false }), pushed(0, 0));
});

test('Meta coming up lets go of every key, as macOS sends no keyup for a key let go while it is down', () => {
  const controls = new HeldControls();
  const meta = (down: boolean): InputEvent => ({ kind: 'key', code: 'MetaLeft', key: 'Meta', down, repeat: false });
  controls.heard([meta(true), key('KeyW', true), meta(false)]);
  assert.deepEqual(controls.now(null), pushed(0, 0));
});
