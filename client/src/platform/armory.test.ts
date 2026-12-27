import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skinFilter, skinned } from './armory.ts';

/** What Chrome's own filter makes of some colours, read back from its canvas. */
const from = [0xee0055, 0x223344, 0xccddee, 0x785a3c, 0xffffff, 0x0ac81e];
const drawn = {
  dusk: [0x1e52ad, 0x382f3a, 0xe2c8e2, 0x7a549b, 0xe2dae2, 0xe25fa1],
  glacier: [0x00982c, 0x3e464c, 0xfeffff, 0x3f98a9, 0xffffff, 0x9eaeff],
  solar: [0xb65049, 0x553924, 0xffff95, 0xb76b3d, 0xffffe9, 0xd19637],
};
const channels = (colour: number) => [16, 8, 0].map((shift) => (colour >> shift) & 255) as [number, number, number];

test('a skin on a pixel is the colour the filter of the page gives it, and as clear as it was', () => {
  assert.equal(skinFilter(), 'none');
  assert.equal(skinFilter('dusk'), 'sepia(0.75) saturate(2.2) hue-rotate(233deg) brightness(0.89)');
  for (const skin of ['dusk', 'glacier', 'solar'] as const)
    for (const [i, colour] of from.entries())
      for (const alpha of [255, 90, 0]) {
        const [red, green, blue] = channels(colour);
        const pixel = skinned((alpha << 24) | (blue << 16) | (green << 8) | red, skin);
        const off = channels(drawn[skin][i]!).map((channel, n) => Math.abs(channel - ((pixel >>> (8 * n)) & 255)));
        assert.ok(Math.max(...off) <= 1, `${skin} of ${colour.toString(16)} is off by ${off.join(', ')}`);
        assert.equal(pixel >>> 24, alpha);
      }
});
