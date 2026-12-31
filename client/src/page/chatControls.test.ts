import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pad } from '../platform/input.ts';
import { ChatKeys, opensChat } from './chatKeys.ts';
import { ChatPad, type ChatAction } from './chatPad.ts';

function sample(held: number[], axes = [0, 0, 0, 0]): Pad {
  const pressed = Array.from({ length: 17 }, (_unused, index) => held.includes(index));
  return { standard: true, pressed, buttons: pressed.map(Number), axes };
}

test('View + Start can arrive together or in either order without opening the wrist or pause', () => {
  for (const first of [8, 9, null]) {
    const pad = new ChatPad();
    const actions: ChatAction[] = [];
    const act = (action: ChatAction) => actions.push(action);
    if (first) {
      assert.deepEqual(pad.read(sample([first], [0.8]), 'ready', act, 0), sample([], [0.8]));
      assert.equal(pad.read(undefined, 'ready', act, 30), undefined);
    }
    assert.equal(pad.read(sample([8, 9]), 'ready', act, 60), undefined);
    assert.equal(pad.read(sample([9]), 'active', act, 70), undefined);
    assert.equal(pad.read(sample([]), 'active', act, 80), undefined);
    assert.deepEqual(actions, ['open']);
  }
});

test('a single menu press still works, including a quick tap and an unchanged gamepad timestamp', () => {
  const pad = new ChatPad();
  const act = () => assert.fail('unexpected chat command');
  assert.deepEqual(pad.read(sample([8]), 'ready', act, 0), sample([]));
  assert.deepEqual(pad.read(sample([]), 'ready', act, 20), sample([8]));
  assert.deepEqual(pad.read(undefined, 'ready', act, 40), sample([]));
  assert.equal(pad.read(undefined, 'ready', act, 60), undefined);
  assert.deepEqual(pad.read(sample([9]), 'ready', act, 200), sample([]));
  assert.deepEqual(pad.read(undefined, 'ready', act, 375), sample([9]));
  assert.deepEqual(pad.read(sample([8, 9]), 'ready', act, 400), sample([8, 9]));
  assert.deepEqual(pad.read(sample([]), 'ready', act, 420), sample([]));
  assert.deepEqual(pad.read(sample([9]), 'off', act, 500), sample([9]));
  assert.equal(pad.read(null, 'ready', act, 520), null);
  const other = { ...sample([8, 9]), standard: false };
  assert.deepEqual(pad.read(other, 'ready', act, 560), other);
});

test('chat owns A, B, Start, both bumpers and all four D-pad directions, one action per press', () => {
  const pad = new ChatPad();
  const actions: ChatAction[] = [];
  const act = (action: ChatAction) => actions.push(action);
  for (const key of [0, 1, 9, 4, 5, 12, 13, 14, 15]) {
    assert.equal(pad.read(sample([key]), 'active', act), undefined);
    assert.equal(pad.read(sample([key], [0.1]), 'active', act), undefined);
    pad.read(sample([]), 'active', act);
  }
  assert.deepEqual(actions, ['choose', 'back', 'back', 'cycle', 'cycle', 'previous', 'next', 'previous', 'next']);
});

test('chat holds sticks and buttons until neutral without swallowing unrelated fresh presses', () => {
  const pad = new ChatPad();
  const actions: ChatAction[] = [];
  const act = (action: ChatAction) => actions.push(action);
  pad.read(sample([0], [1, 0]), 'ready', act);
  pad.capture();
  pad.read(sample([0, 1], [0.9, 0.1]), 'active', act);
  assert.deepEqual(actions, ['back']);
  pad.capture();
  assert.deepEqual(pad.read(sample([0, 1, 4], [0.2, 0.9, 1]), 'ready', act), sample([4], [0, 0, 1]));
  assert.deepEqual(pad.read(sample([], [0, 0]), 'ready', act), sample([], [0, 0]));
  assert.deepEqual(pad.read(sample([1], [0, 1]), 'ready', act), sample([1], [0, 1]));
});

test('keys held across chat focus boundaries cannot type, move, or close another screen', () => {
  const keys = new ChatKeys();
  assert.equal(keys.down('KeyW', false), false);
  keys.down('KeyY', false);
  keys.capture();
  assert.equal(keys.down('KeyW', true), true);
  assert.equal(keys.down('KeyY', true), true);
  assert.equal(keys.up('KeyW'), true);
  assert.equal(keys.down('KeyW', false), false);
  assert.equal(keys.down('KeyW', true), false);
  keys.down('Escape', false);
  keys.capture();
  assert.equal(keys.down('KeyW', true), true);
  assert.equal(keys.down('Escape', true), true);
  assert.equal(keys.down('KeyW', false), false, 'missed keyup on blur');
  assert.equal(keys.up('KeyW'), false);
});

test('the shifted number row stays available for field bindings while slash still opens chat', () => {
  assert.equal(opensChat('/', 'Digit7'), false);
  assert.equal(opensChat('/', 'Slash'), true);
  assert.equal(opensChat('/', 'NumpadDivide'), true);
  assert.equal(opensChat('Y', 'KeyZ'), true);
});
