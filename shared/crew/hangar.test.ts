import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangarOf, parkedIn } from './hangar.ts';

const parked = (ranks: unknown) => parkedIn(hangarOf(ranks));

test('the hangar holds what its commander has unlocked, and is empty for anyone else', () => {
  for (const none of [undefined, null, {}, 'no ranks', { supply: 4, panther: 0 }])
    assert.deepEqual(parked(none), { panther: null, meerkat: null });
  assert.deepEqual(parked({ panther: 1 }), { panther: 'roof', meerkat: null });
  assert.deepEqual(parked({ meerkatLauncher: 1 }), { panther: null, meerkat: 'launcher' });
  assert.deepEqual(parkedIn(), { panther: null, meerkat: null });
});

test('one of each stands there: the one of the highest rank, or the first of those that share it', () => {
  assert.deepEqual(parked({ pantherSupply: 1, meerkatLauncher: 1 }), { panther: 'rack', meerkat: 'launcher' });
  assert.equal(parked({ panther: 1, pantherSupply: 2 }).panther, 'rack');
  assert.equal(parked({ panther: 2, pantherSupply: 2 }).panther, 'roof');
  assert.equal(parked({ meerkatAuto: 1, meerkatCannon: 3, meerkatLauncher: 2 }).meerkat, 'cannon');
  assert.equal(parked({ meerkatLauncher: 2, meerkatCannon: 2 }).meerkat, 'cannon');
  assert.deepEqual(parked({ panther: 4, meerkatAuto: 4, meerkatLauncher: 4 }), { panther: 'roof', meerkat: 'auto' });
  assert.ok(hangarOf({ pantherSupply: 4, meerkatLauncher: 4 }) < 256, 'the room sends it as one byte');
});
