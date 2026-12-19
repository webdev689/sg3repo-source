import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recorder } from './recorder.ts';
test('the wrist tracks loss, braking and resumption at the actual boundary', () => {
  for (const x of [-26, 24.7]) {
    const site = { x, z: 70, radius: 3.5, linked: false, progress: 0.54, alerted: true };
    assert.equal(recorder(site, 3.5), x > 0 ? 'Paused  54%' : 'Losing sync  54%');
    assert.equal(recorder(site, 3.499), 'Copying  54%');
    assert.equal(recorder({ ...site, linked: true }, 5), 'Complete');
  }
});
