import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent, Pad } from '../platform/input.ts';
import { HomeInput, type HomeVisit } from './homeInput.ts';

const view = { width: 1536, height: 864, ratio: 2 };
function key(key: string, down = true): InputEvent {
  return { kind: 'key', code: '', key, down, repeat: false };
}
function finger(id: number, phase: 'down' | 'up' | 'move', x: number, y: number): InputEvent {
  return { kind: 'pointer', type: 'touch', id, phase, x, y, button: 0 };
}
function player() {
  const input = new HomeInput();
  const actions: string[] = [];
  const visit: HomeVisit = {
    time: 65,
    dt: 0.04,
    steady: true,
    sens: 1,
    alias: 'Kestrel',
    transmit: () => actions.push('transmit'),
    skip: () => actions.push('skip'),
    mute: () => actions.push('mute'),
    leave: () => actions.push('leave'),
  };
  const frame = (events: InputEvent[], time = 65, pad: Pad | null = null) =>
    input.pull(events, pad, view, { ...visit, time });
  return { input, actions, frame };
}

test('the flight gates movement and a skip does not trigger an interaction at the pad', () => {
  const { frame, actions } = player();
  const cut = frame([key('Enter'), key('w')], 4);
  assert.equal(cut.use, false);
  assert.equal(cut.z, 0);
  assert.deepEqual(actions, ['skip']);
  assert.equal(frame([key('Enter')], 52.5).use, false);
  const before = frame([key('w'), key('p'), key('Escape'), key('e')], 56.49);
  assert.equal(before.use, false);
  assert.equal(before.z, 0);
  const ready = frame([], 56.5);
  assert.equal(ready.use, false);
  assert.equal(ready.z, 0);
  assert.equal(frame([key('w')], 56.5).z, 1);
  assert.equal(frame([{ kind: 'blur' }]).z, 0);
  frame([key('U'), key('p')]);
  assert.deepEqual(actions, ['skip', 'mute', 'leave']);
});

test('input that straddles a transfer cannot send the player away from the spawn', () => {
  const { actions, frame } = player();
  const pad = { standard: true, pressed: [true], buttons: [1], axes: [0, 0, 0, 0] };
  frame([key('Enter'), key('Escape')], 51);
  frame([finger(1, 'down', 510, 221)], 55.8, pad);
  assert.equal(frame([finger(1, 'up', 510, 221)], 56.5, pad).use, false);
  assert.deepEqual(actions, []);
  frame([], 56.6);
  assert.equal(frame([], 56.7, pad).use, true);
  const leaving = frame([key('w'), key('e'), key('p')], 57);
  assert.deepEqual(actions, ['leave']);
  assert.equal(leaving.z, 0);
  assert.equal(leaving.use, false);
});

test('Meta coming up lets every key go, as macOS sends no keyup for a key let go while Cmd is down', () => {
  const { frame } = player();
  assert.equal(frame([key('w')]).z, 1);
  assert.equal(frame([key('Meta', false)]).z, 0);
});

test('the left thumb can run while a second finger looks, then taps to talk', () => {
  const { frame, actions } = player();
  const move = frame([
    finger(1, 'down', 30, 260),
    finger(2, 'down', 701, 245),
    finger(1, 'move', 55, 189),
    finger(2, 'move', 672, 223),
  ]);
  assert.equal(move.touch, true);
  assert.equal(move.sprint, true);
  assert.ok(move.x > 0 && move.z > 0 && Math.hypot(move.x, move.z) <= 1.000001);
  assert.ok(move.turn < 0 && move.tilt > 0);
  assert.equal(frame([finger(2, 'up', 672, 223)]).use, false);
  const tap = frame([finger(2, 'down', 510, 221), finger(2, 'up', 510, 221)]);
  assert.equal(tap.use, true);
  assert.ok(tap.z > 0);
  assert.equal(frame([finger(1, 'up', 55, 189)]).x, 0);
  frame([finger(2, 'down', 740, 28)]);
  assert.deepEqual(actions, ['leave']);
});

test('a held pad A from the preceding mission cannot cut the next scene', () => {
  const { input, frame, actions } = player();
  const pad = { standard: true, pressed: [true], buttons: [1], axes: [0, -1, 0.2, 0] };
  input.reset(false, pad);
  frame([], 4, pad);
  assert.deepEqual(actions, []);
  frame([], 4.1, null);
  frame([], 4.2, pad);
  assert.deepEqual(actions, ['skip']);
  const walk = frame([], 56.5, pad);
  assert.equal(walk.use, false);
  assert.equal(walk.z, 1);
  assert.ok(walk.turn > 0);
});

test('a short mouse click interacts while dragging and releasing only looks', () => {
  const { frame } = player();
  const down: InputEvent = { kind: 'pointer', id: 1, phase: 'down', type: 'mouse', button: 0, x: 140, y: 200 };
  const up: InputEvent = { ...down, phase: 'up' };
  assert.equal(frame([down, up]).use, true);
  const drag = frame([down, { kind: 'move', x: 240, y: 225, dx: 100, dy: 25 }, up]);
  assert.equal(drag.use, false);
  assert.ok(drag.turn > 0 && drag.tilt < 0);
});
