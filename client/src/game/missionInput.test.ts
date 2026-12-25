import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import { controls, hear } from './controls.ts';
import { key, padOf, runAt, shellAt, VIEW } from './shellForTests.ts';
import type { FieldRun } from './menuState.ts';

const hold = { phase: 'ready', core: { x: 0, z: 0 }, exit: { phase: 'locked' }, gates: [] } as unknown as NonNullable<
  FieldRun['hold']
>;
/** A shell on a mission's ground, its input as a tick is given it. */
function onMission(fields: Partial<FieldRun> = {}) {
  const { shell } = shellAt('breach', { hold, ...fields });
  const send = (...events: InputEvent[]) => hear(shell, events, VIEW);
  const tick = (pad: ReturnType<typeof padOf> | null = null) => ({ ...controls(shell, pad), ...shell.take() });
  return { shell, send, tick };
}

test('on a mission Use is a press for what takes one, and holds for what takes time until it is let go', () => {
  const { send, tick } = onMission();
  send(key('e'));
  const first = tick();
  assert.deepEqual([first.interact, first.acts], [true, ['use']]);
  assert.deepEqual([tick().interact, tick().acts], [true, undefined], 'a held key is one press');
  send(key('e', false));
  assert.ok(!tick().interact);
});

test('a controller holds Use on a mission as well, and letting go between two ticks starts the hold again', () => {
  const { send, tick } = onMission();
  assert.equal(tick(padOf([0])).interact, true);
  assert.equal(tick(padOf([0])).interact, true);
  assert.ok(!tick(padOf()).interact);
  send(key('e'), key('e', false), key('e'));
  assert.equal(tick().interact, false, 'the rules never heard the key come up');
  assert.equal(tick().interact, true);
});

test('off a mission a held Use is a press and nothing more', () => {
  const { shell } = shellAt('breach');
  hear(shell, [key('e')], VIEW);
  const input = { ...controls(shell, null), ...shell.take() };
  assert.deepEqual([input.interact, input.acts], [undefined, ['use']]);
  assert.equal(runAt('breach').hold, undefined);
});
