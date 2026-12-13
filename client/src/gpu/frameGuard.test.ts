import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FrameGuard } from './frameGuard.ts';

test('a part that throws is reported and the frames go on', () => {
  const reported: unknown[] = [];
  const guard = new FrameGuard((error) => reported.push(error));
  let after = 0;
  for (let frame = 0; frame < 3; frame++) {
    guard.run(() => {
      throw new Error('the drawing failed');
    });
    after++;
  }
  assert.equal(after, 3);
  assert.equal(reported.length, 1, 'the same failure every frame is reported once');
  assert.match(String(reported[0]), /the drawing failed/);
});

test('different failures are each reported, up to a limit', () => {
  const reported: unknown[] = [];
  const guard = new FrameGuard((error) => reported.push(error));
  for (let kind = 0; kind < 100; kind++)
    guard.run(() => {
      throw new Error(`failure ${kind}`);
    });
  assert.equal(reported.length, 32);
});

test('work that does not throw is run, reports nothing, and is said to have run whole', () => {
  const reported: unknown[] = [];
  const guard = new FrameGuard((error) => reported.push(error));
  let ran = false;
  assert.equal(
    guard.run(() => {
      ran = true;
    }),
    true,
  );
  assert.ok(ran);
  assert.deepEqual(reported, []);
  assert.equal(
    guard.run(() => {
      throw new Error('a part that failed');
    }),
    false,
    'work that threw says so',
  );
});
