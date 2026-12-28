import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { pin, stop } from './wayHud.ts';

test('a mission marker leads around the bank, turns on the bridge and counts the whole walk', () => {
  const run = { p: { x: 0, z: 0 } },
    exit = { x: 0, z: -10 };
  const field = {
    route: ({ x }: { x: number }) =>
      x
        ? [
            [6, -10],
            [0, -10],
          ]
        : [
            [6, 0],
            [6, -10],
            [0, -10],
          ],
  };
  setFrame({ run, field, screen: REF_SCREEN } as unknown as Frame);
  const first = pin(run, exit, true, { id: 2 });
  assert.equal(first.id, 2);
  assert.equal(first.bearing, Math.PI / 2);
  assert.equal(first.distance, 22);
  assert.equal(first.distance, stop(run, exit, 'Transmat', 'Ready').distance);
  for (const signal of [{ threat: 'contact' }, { aid: true }] as const) {
    const direct = pin(run, exit, false, signal);
    assert.equal(direct.bearing, 0);
    assert.equal(direct.distance, 10);
  }
  run.p.x = 6;
  const crossing = pin(run, exit, true);
  assert.equal(crossing.bearing, 0);
  assert.equal(crossing.distance, 16);
  setFrame({ run, screen: REF_SCREEN } as unknown as Frame);
  const direct = pin(run, exit, true);
  assert.equal(direct.bearing, Math.atan2(-6, 10));
  assert.equal(direct.distance, 12);
});
