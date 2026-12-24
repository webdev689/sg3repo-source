import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Warp } from './warp.ts';

test('a vessel that moves streaks from the planet it leaves to the one it comes to, under cover', () => {
  const warp = new Warp();
  assert.equal(warp.frame('', 'Raum', 0, false), false, 'seen first, it is where it is');
  assert.equal(warp.frame('', 'Kestrel', 0.02, false), true);
  assert.deepEqual([warp.active, warp.outside, warp.berth, warp.streaks], [true, 'Raum', '', 0]);
  let changed = 0;
  for (let i = 0; i < 400 && warp.active; i++) {
    const before = warp.outside;
    assert.equal(warp.frame('', 'Kestrel', 0.01, false), false, 'it leaves once');
    if (warp.outside !== before) {
      changed++;
      assert.equal(warp.streaks, 1, 'nothing outside shows as the planet changes');
    }
  }
  assert.deepEqual([changed, warp.active, warp.berth, warp.streaks], [1, false, 'Kestrel', 0]);
});

test('boarding another vessel, coming back on deck and a steady view have no streaks', () => {
  const warp = new Warp();
  warp.frame('', 'Raum', 0, false);
  assert.equal(warp.frame('Harrow', 'Nacre', 0.02, false), false);
  assert.equal(warp.outside, 'Nacre');
  warp.frame(null, 'Nacre', 0.02, false);
  assert.equal(warp.frame('Harrow', 'Tern', 0.02, false), false);
  assert.equal(warp.frame('Harrow', 'Rusk', 0.02, true), true);
  assert.deepEqual([warp.active, warp.outside, warp.streaks], [true, 'Rusk', 0], 'at once, with none round it yet');
  warp.frame('Harrow', 'Rusk', 1.5, true);
  assert.equal(warp.streaks, 0);
  // A leader who warps takes those aboard along, and one who leaves the deck during it is not shown the rest.
  assert.equal(warp.frame('Harrow', 'Mire', 0.02, false), true);
  warp.frame(null, 'Mire', 0.5, false);
  assert.equal(warp.active, false);
});
