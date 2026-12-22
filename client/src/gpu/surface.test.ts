import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxOf, joined, slotsOf } from './surface.ts';

test('a triangle covers its own box of the sheet, in the sheet’s pixels', () => {
  const mesh = Float32Array.of(9, 0.25, 0.5, 9, 0.75, 0.25, 9, 0.5, 1);
  assert.deepEqual(boxOf(mesh, 0, 3, 1, 64, 32), [16, 8, 48, 32]);
});

test('triangles of one tile join into it, and a tile four pixels away stays its own', () => {
  const tiles = joined([
    [0, 0, 8, 8],
    [24, 0, 32, 8],
    [8, 0, 16, 8],
    [0, 8, 16, 16],
  ]);
  assert.deepEqual(tiles, [
    [24, 0, 32, 8],
    [0, 0, 16, 16],
  ]);
});

test('each cell of the slots’ picture names the whole tile it lies in', () => {
  const written: { data: Uint16Array; layout: GPUTexelCopyBufferLayout; size: number[] }[] = [];
  const device = {
    createTexture: () => ({}),
    queue: {
      writeTexture(_to: object, data: Uint16Array, layout: GPUTexelCopyBufferLayout, size: number[]) {
        written.push({ data, layout, size });
      },
    },
  } as unknown as GPUDevice;
  slotsOf(device, 32, 16, [
    [0, 0, 11, 16],
    [16, 0, 32, 8],
  ]);
  const [{ data, layout, size }] = written as [(typeof written)[0]];
  assert.deepEqual([size, layout.bytesPerRow], [[8, 4], 64]);
  const slot = (x: number, y: number) => [...data.subarray((y * 8 + x) * 4, (y * 8 + x) * 4 + 4)];
  assert.deepEqual(slot(2, 3), [0, 0, 11, 16]);
  assert.deepEqual(slot(3, 0), [0, 0, 0, 0]);
  assert.deepEqual(slot(7, 1), [16, 0, 32, 8]);
});
