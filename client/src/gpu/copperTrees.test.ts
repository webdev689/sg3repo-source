import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copperTrees } from './districts.ts';
import type { Rect } from './raumData.ts';

test('the four Sol Court crown replacements clear the previous silhouettes and leave smaller plants intact', () => {
  const regions: Record<string, Rect> = { 'palm.0': [542, 1510, 48, 48] };
  const actions: unknown[][] = [];
  const ctx = {
    clearRect: (...args: number[]) => actions.push(['clear', ...args]),
    drawImage: (...args: unknown[]) => actions.push(['draw', ...args]),
  } as unknown as OffscreenCanvasRenderingContext2D;
  const sheet = { width: 424, height: 384 } as ImageBitmap;
  for (let i = 0; i < 4; i++) regions['copper.' + i] = [813 + 216 * i, 1314, 212, 192];
  copperTrees(ctx, regions, sheet);
  assert.equal(actions.length, 8);
  for (let i = 0; i < 4; i++) {
    const dest = regions['copper.' + i]!;
    assert.deepEqual(actions[i * 2], ['clear', ...dest]);
    assert.deepEqual(actions[i * 2 + 1], ['draw', sheet, (i % 2) * 212, Math.floor(i / 2) * 192, 212, 192, ...dest]);
  }
  assert.throws(() => copperTrees(ctx, regions, { width: 212, height: 192 } as ImageBitmap), /tree sheet/);
});

test('a missing or invalid destination cannot paint over another part of the city atlas', () => {
  const ctx = {
    clearRect() {
      assert.fail('bad target was touched');
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  const sheet = { width: 424, height: 384 } as ImageBitmap;
  assert.throws(() => copperTrees(ctx, {}, sheet), /tree crop/);
  for (const rect of [
    [2030, 0, 212, 192],
    [20, -2, 212, 192],
    [0, 1450, 212, 192],
    [0, 0, 128, 128],
  ] as Rect[]) {
    assert.throws(() => copperTrees(ctx, { 'copper.0': rect }, sheet), /tree crop/);
  }
  const slots: Record<string, Rect> = {};
  for (let i = 0; i < 3; i++) slots['copper.' + i] = [216 * i, 0, 212, 192];
  assert.throws(() => copperTrees(ctx, slots, sheet), /Missing copper tree crop/);
  slots['copper.3'] = [400, 0, 212, 192];
  assert.throws(() => copperTrees(ctx, slots, sheet), /Overlapping copper tree crops/);
});
