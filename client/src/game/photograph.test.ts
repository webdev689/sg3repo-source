import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Photograph } from './photograph.ts';

test('the family photograph is optional and cannot steal another interaction', () => {
  const photo = new Photograph();
  const spot = { x: 0, z: 16 };
  let count = 0;
  const input = { time: 60, use: true, photoClick: () => count++ };
  assert.equal(photo.update({ time: 60, use: true }, spot, -1, false), undefined);
  assert.equal(photo.update(input, spot, 0, false), 'hint');
  assert.equal(photo.update(input, spot, -1, true), undefined);
  assert.equal(photo.update(input, spot, -1, false), 'offer');
  assert.equal(photo.update(input, { x: 3, z: 4 }, -1, false), undefined);
  assert.equal(count, 0);
  assert.equal(photo.update(input, spot, -1, false), 'offer');
  assert.equal(photo.update(input, spot, -1, false), 'sent');
  assert.equal(count, 1);
  assert.equal(photo.update({ ...input, time: 60.22 }, spot, -1, false), 'sent');
  assert.equal(count, 1);
  assert.equal(photo.update({ ...input, time: 60.3 }, spot, -1, true), undefined);
  assert.equal(count, 2);
  assert.equal(photo.update({ ...input, time: 64 }, spot, -1, false), undefined);
  assert.equal(count, 2);
});
