// A ready body is sampled once from the shaded sheet, at the native tile's anchor.
// Loading a second sight can reuse an exposure. A dropped weapon has no reload clock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GunAtlas } from './firearmAtlas.ts';
import { prepareReady } from './readyPlate.ts';

test('a dropped weapon copies the double-resolution bodies once and skips unused poses', async (t) => {
  const copies: number[][] = [];
  const placed: number[][] = [];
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
    clearRect() {}
    getImageData(x: number, y: number, w: number, h: number) {
      assert.equal(x + y, 0);
      return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
    }
    putImageData(tile: ImageData, x: number, y: number) {
      placed.push([x, y, tile.width, tile.height]);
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
  const plate = await prepareReady(sheet, gun);
  assert.deepEqual(copies, [
    [32, 95, 40, 28, 0, 0, 40, 28],
    [72, 95, 38, 30, 0, 0, 38, 30],
  ]);
  assert.deepEqual(placed, [
    [38, 0, 40, 28],
    [0, 0, 38, 30],
  ]);
  assert.deepEqual([...plate!.boxes.keys()].sort(), [0, 1]);
  // On a slow phone each tile outlasts a turn, and the game must still have one between them.
  let clock = 0,
    turns = 0;
  t.mock.method(performance, 'now', () => (clock += 9));
  const beat = setInterval(() => turns++, 0);
  t.after(() => clearInterval(beat));
  await prepareReady(sheet, gun);
  assert.ok(turns > 0);
});
