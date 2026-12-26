import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artAt } from '../../platform/art.ts';
import { Keel } from './keel.ts';

globalThis.createImageBitmap = () => Promise.reject(new Error('no pictures here'));

test("the bridge's worlds are asked for beside the deck and the hull, not after them", (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url);
    return new Promise(() => undefined);
  });
  void Keel.prepare({} as GPUDevice, 'bgra8unorm', () => undefined);
  for (const name of ['mission/keel/deck', 'mission/keel/hull', 'mission/keel/worlds'] as const)
    assert.ok(asked.includes(artAt(name)), name);
});
