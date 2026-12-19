import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crossing } from './crossing.ts';

test('the bow and stern both clear the full frame with a constant broadside lens', () => {
  for (const aspect of [4 / 3, 16 / 9, 844 / 390, 21 / 9]) {
    const begin = crossing(0, aspect),
      middle = crossing(1.21, aspect),
      end = crossing(2.42, aspect);
    const span = 4.9 * Math.tan((begin.hfov * Math.PI) / 360);
    assert.ok(begin.eye[0] + span < -8.56);
    assert.ok(end.eye[0] - span > 8.48);
    assert.equal(middle.eye[0], 0);
    assert.equal(begin.eye[2], end.eye[2]);
    assert.equal(begin.hfov, end.hfov);
    assert.equal(begin.yaw, 0);
  }
});
