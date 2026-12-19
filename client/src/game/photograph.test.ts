import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Photograph, photoFrame } from './photograph.ts';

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

test('the complete photo is a valid touch target beyond the stick and below Leave', () => {
  for (const [width, height] of [
    [640, 320],
    [844, 390],
    [1024, 768],
    [1536, 720],
  ] as const) {
    const { x, y, scale } = photoFrame(width, height, true);
    assert.ok(x > width * 0.43 && x + 351 * scale < width);
    assert.ok(y > 53 * Math.max(0.8, Math.min(width / 768, height / 432)) && y + 72 * scale < height);
  }
});
