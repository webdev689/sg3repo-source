import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangarOf, parkedIn } from './hangar.ts';

const parked = (ranks: unknown) => parkedIn(hangarOf(ranks));

test('the hangar holds what its commander has unlocked, and is empty for anyone else', () => {
  for (const none of [undefined, null, {}, 'no ranks', { supply: 4, panther: 0 }])
    assert.deepEqual(parked(none), { panther: false, meerkat: null });
  assert.deepEqual(parked({ panther: 1 }), { panther: true, meerkat: null });
  assert.deepEqual(parked({ meerkatLauncher: 1 }), { panther: false, meerkat: 'launcher' });
  assert.deepEqual(parkedIn(), { panther: false, meerkat: null });
});

test('one Meerkat stands there: the one of the highest rank, or the first of those that share it', () => {
  assert.equal(parked({ meerkatAuto: 1, meerkatCannon: 3, meerkatLauncher: 2 }).meerkat, 'cannon');
  assert.equal(parked({ meerkatLauncher: 2, meerkatCannon: 2 }).meerkat, 'cannon');
  assert.deepEqual(parked({ panther: 4, meerkatAuto: 4, meerkatLauncher: 4 }), { panther: true, meerkat: 'auto' });
  assert.ok(hangarOf({ panther: 4, meerkatLauncher: 4 }) < 256, 'the room sends it as one byte');
});
