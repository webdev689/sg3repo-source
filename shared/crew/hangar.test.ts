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
});

test('a Mastiff takes a free lift or wins the Panther’s on a tied rank', () => {
  const full = hangarOf({ meerkatLauncher: 4, mastiff: 1 });
  assert.ok(full < 256, 'the room sends it as one byte');
  assert.deepEqual(parkedIn(full), { panther: null, meerkat: 'launcher', mastiff: true });
  const both = { panther: 1, pantherSupply: 3, meerkatAuto: 1 };
  assert.deepEqual(parked({ ...both, mastiff: 2 }), { panther: 'rack', meerkat: 'auto' });
  assert.deepEqual(parked({ ...both, mastiff: 3 }), { panther: null, meerkat: 'auto', mastiff: true });
  assert.deepEqual(parked({ panther: 4, mastiff: 1 }), { panther: 'roof', meerkat: null, mastiff: true });
  assert.equal(hangarOf({ mastiff: 0 }), 0);
  assert.deepEqual(parked({ mastiff: 1 }), { panther: null, meerkat: null, mastiff: true });
});
