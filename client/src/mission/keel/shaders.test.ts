import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAUSSIAN, KEEL_BLUR } from './shaders.ts';

test("the blur's 13 taps add up to one", () => {
  const total = GAUSSIAN.centre + 2 * GAUSSIAN.pairs.reduce((sum, [, weight]) => sum + weight, 0);
  assert.ok(Math.abs(total - 1) < 1e-6);
});

test('each linear tap stands for two neighbouring taps of one Gaussian, sigma 2.25 texels', () => {
  const sigma = 2.25;
  const taps = Array.from({ length: 7 }, (_, i) => Math.exp(-(i * i) / (2 * sigma * sigma)));
  const sum = taps[0]! + 2 * taps.slice(1).reduce((a, b) => a + b, 0);
  const g = taps.map((t) => t / sum);
  assert.ok(Math.abs(g[0]! - GAUSSIAN.centre) < 1e-4);
  GAUSSIAN.pairs.forEach(([radius, weight], k) => {
    const i = 2 * k + 1;
    assert.ok(Math.abs(g[i]! + g[i + 1]! - weight) < 1e-4);
    assert.ok(Math.abs((i * g[i]! + (i + 1) * g[i + 1]!) / (g[i]! + g[i + 1]!) - radius) < 1e-3);
  });
});

test('the blur shader carries every weight and distance', () => {
  for (const value of [GAUSSIAN.centre, ...GAUSSIAN.pairs.flat()]) assert.ok(KEEL_BLUR.includes(String(value)));
});
