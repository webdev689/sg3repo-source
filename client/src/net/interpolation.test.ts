import assert from 'node:assert/strict';
import { test } from 'node:test';
import { probeOf } from '../rules/rules.ts';
import { DrawClock, placesAt } from './interpolation.ts';
import type { Held } from './snapshots.ts';

/** A held snapshot at `tick` with each player standing at the x given. */
const held = (tick: number, across: Record<number, number>): Held => ({
  tick,
  bodies: new Map(Object.entries(across).map(([player, x]) => [Number(player), probeOf(x, 0, 0, 0)])),
});

test('others are drawn between the snapshots either side, never past the newest', () => {
  const kept = [held(10, { 1: 0, 2: 5, 3: 9 }), held(12, { 1: 2, 2: 5, 4: 7 })];
  assert.deepEqual(placesAt(kept, 11, 1), [
    { x: 5, y: 0 },
    { x: 7, y: 0 },
  ]);
  assert.deepEqual(placesAt(kept, 11.5, 2), [
    { x: 1.5, y: 0 },
    { x: 7, y: 0 },
  ]);
  assert.deepEqual(placesAt(kept, 40, 2), [
    { x: 2, y: 0 },
    { x: 7, y: 0 },
  ]);
  assert.deepEqual(placesAt([], 11, 1), []);
});

test('the moment drawn keeps the frames pace, eases onto the snapshots, and jumps after a pause', () => {
  const clock = new DrawClock(4);
  const near = (got: number, wanted: number) => assert.ok(Math.abs(got - wanted) < 1e-9, `${got} is not ${wanted}`);
  near(clock.tickAt(100, 1), 97 - 0.05);
  near(clock.tickAt(102, 1), 97.95 + 0.05 * 0.05);
  assert.equal(clock.tickAt(500, 1), 496, 'far behind, it jumps');
  assert.equal(clock.tickAt(500, 10), 500, 'and never runs past the newest snapshot');
});

test('the moment drawn never goes back, however long a frame after the snapshots stop', () => {
  for (const ticks of [16, 17, 18, 20, 24, 31]) {
    const clock = new DrawClock(4);
    // Two frames to each snapshot; then the snapshots stop, and the moment drawn reaches the newest and stands.
    for (let frame = 2; frame <= 200; frame++) clock.tickAt(frame - (frame % 2), 1);
    let standing = 0;
    for (let frame = 0; frame < 60; frame++) standing = clock.tickAt(100, 1);
    const after = clock.tickAt(100, ticks);
    assert.ok(after >= standing, `a frame of ${ticks} ticks drew ${after} after ${standing}`);
  }
});
