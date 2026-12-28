import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from './juniperSound.ts';

test('standalone effects stay within the sample range and fade their loop boundaries', () => {
  for (const name of [
    'rain',
    'wind',
    'engine',
    'rifle',
    'panther',
    'meerkat',
    'blast',
    'step',
    'cut',
    'mag',
  ] as const) {
    const v = sample(name);
    let energy = 0;
    for (const amplitude of v) {
      assert.ok(Number.isFinite(amplitude) && Math.abs(amplitude) <= 1);
      energy += amplitude * amplitude;
    }
    assert.ok(energy / v.length > 0.0001);
    assert.ok(v[0] === 0 && v.at(-1) === 0);
  }
});
