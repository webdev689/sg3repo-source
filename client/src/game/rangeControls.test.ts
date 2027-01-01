import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../platform/messages.ts';
import { freshPrefs } from '../platform/preferences.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { RangeControls } from './rangeControls.ts';
import type { RangeSession } from './rangeSession.ts';

const session = {
  gun: { state: { aim: 0 } },
  ...{ drills: { phase: 'idle', active: false }, sights: [], foundry: 'Jovian' },
  frame() {},
} as unknown as RangeSession;
const view = { width: REF_SCREEN.width, height: REF_SCREEN.height, ratio: 1 } as View;
const key = (name: string, code: string, down: boolean) =>
  ({ kind: 'key', key: name, code, down, repeat: false }) as const;
const read = (controls: RangeControls, ...events: ReturnType<typeof key>[]) =>
  controls.read(session, REF_SCREEN, view, 0.1, events, null, freshPrefs(false), true, () => undefined);

test('a key is let go by where it is on the keyboard, and every one as a Mac lets go of Command', () => {
  // Option writes another letter, and a Mac says nothing of a key let go while Command is down
  for (const up of [key('j', 'KeyJ', false), key('\u2206', 'KeyJ', false), key('Meta', 'MetaLeft', false)]) {
    const controls = new RangeControls();
    read(controls, key('j', 'KeyJ', true));
    assert.equal(controls.fire, true);
    read(controls, up);
    assert.equal(controls.fire, false, up.key);
  }
  const controls = new RangeControls();
  read(controls, key('k', 'KeyK', true), key('ArrowRight', 'ArrowRight', true));
  const { yaw } = controls;
  assert.equal(controls.aim, true);
  assert.ok(yaw > 0);
  read(controls, key('Meta', 'MetaLeft', false));
  assert.deepEqual([controls.aim, controls.yaw], [false, yaw], 'the view stands still');
});
