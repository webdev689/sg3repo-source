import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { bloodCel, loadBlood } from './blood.ts';

const asked: unknown[] = [];
globalThis.OffscreenCanvas = class {
  readonly getContext = (_kind: string, options?: unknown) => (asked.push(options), { drawImage() {} });
} as unknown as typeof OffscreenCanvas;
globalThis.createImageBitmap = () => Promise.resolve({} as ImageBitmap);
mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('sheet')));

test('blood is cut onto canvases kept in memory, so drawing it on a body never waits for the GPU', async () => {
  await loadBlood();
  const spray = bloodCel('spray', 3, 1, 96);
  bloodCel('pool', 0, 0);
  assert.deepEqual(asked, Array(2).fill({ willReadFrequently: true }));
  assert.equal(bloodCel('spray', 3, 1, 96), spray);
  assert.equal(asked.length, 2);
});
