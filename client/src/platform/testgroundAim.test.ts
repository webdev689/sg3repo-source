import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIM_PLACE, AIM_SLIDERS, aimLine, aimPlaceOf } from './testgroundAim.ts';

test('a kept aim place is read back, each number held to its slider, and anything else leaves No Shores’ own', () => {
  assert.deepEqual(aimPlaceOf(null), AIM_PLACE);
  assert.deepEqual(aimPlaceOf('not json'), AIM_PLACE);
  assert.deepEqual(aimPlaceOf(JSON.stringify({ shoulder: -0.6, back: 9, up: 'high', thirdZoom: 0 })), {
    ...AIM_PLACE,
    shoulder: -0.6,
    back: 4,
    thirdZoom: 1,
  });
  for (const [key, , least, most] of AIM_SLIDERS) assert.ok(AIM_PLACE[key] >= least && AIM_PLACE[key] <= most, key);
});

test('the aim place reads as a line to copy', () => {
  assert.equal(aimLine({ ...AIM_PLACE, back: 2.5 }), 'shoulder: 0.8, back: 2.5, up: 0.25, thirdZoom: 1.3');
});
