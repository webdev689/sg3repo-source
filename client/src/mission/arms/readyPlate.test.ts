// A ready body is sampled once from the shaded sheet, at the native tile's anchor.
// Loading a second sight can reuse an exposure, and a reload can reuse its native tile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GunAtlas } from './firearmAtlas.ts';
import { prepareReady } from './readyPlate.ts';

test('prepared ready sheet copies double-resolution bodies once and leaves reload poses alone', (t) => {
  const copies: number[][] = [];
  const sheet = {} as ImageBitmap;
  class Canvas {
    getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return this;
    };
    drawImage(image: ImageBitmap, ...box: number[]) {
      assert.equal(image, sheet);
      copies.push(box);
    }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  Object.defineProperty(globalThis, 'OffscreenCanvas', { value: Canvas, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'OffscreenCanvas', original);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  const view = {
    held: [0, 101, 60],
    shot: [[[1, 103, 57], null], []],
    poses: [[2, 102, 57]],
  };
  const gun = {
    at: [
      [0, 0, 20, 14],
      [20, 0, 19, 15],
      [40, 0, 21, 18],
    ],
    ready: { 0: [32, 95], 1: [72, 95] },
    views: [view, view],
  } as unknown as GunAtlas[string];
  const plate = prepareReady(sheet, gun);
  assert.deepEqual(copies, [
    [32, 95, 40, 28, 0, 0, 40, 28],
    [72, 95, 38, 30, 40, 0, 38, 30],
  ]);
  assert.deepEqual([...plate!.boxes.keys()], [0, 1]);
});
