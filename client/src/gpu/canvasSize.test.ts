import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitted } from './canvasSize.ts';

test('a canvas the device can draw is drawn at its own size', () => {
  assert.deepEqual(fitted({ width: 1600, height: 1200, ratio: 2 }, 8192), { width: 1600, height: 1200, ratio: 2 });
});

test("a canvas wider or taller than the device's widest texture is shrunk to it, keeping its shape and ratio", () => {
  assert.deepEqual(fitted({ width: 10_000, height: 2000, ratio: 2 }, 8192), {
    width: 8192,
    height: 1638,
    ratio: 1.6384,
  });
  assert.deepEqual(fitted({ width: 2000, height: 12_000, ratio: 2 }, 8192), {
    width: 1365,
    height: 8192,
    ratio: 2 * (8192 / 12_000),
  });
  assert.deepEqual(fitted({ width: 10_000, height: 2000, ratio: 1 }, 16_384), {
    width: 10_000,
    height: 2000,
    ratio: 1,
  });
});

test('a hidden canvas still gets a one-pixel buffer, and a broken ratio counts as one', () => {
  assert.deepEqual(fitted({ width: 0, height: 0, ratio: 2 }, 8192), { width: 1, height: 1, ratio: 2 });
  assert.deepEqual(fitted({ width: 10, height: 20, ratio: Number.NaN }, 8192), { width: 10, height: 20, ratio: 1 });
});
