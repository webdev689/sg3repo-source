import assert from 'node:assert/strict';
import { test } from 'node:test';
import { surround, titleBox } from './draw.ts';
import { setFrame, type Frame } from './frame.ts';

// The soft copy is drawn through a tiny canvas; only its calls are stubbed.
globalThis.OffscreenCanvas = class {
  readonly canvas = this;
  readonly getContext = () => this;
  drawImage() {}
} as unknown as typeof OffscreenCanvas;

/** The title's box on a screen of `width`×`height`, and where `surround` draws its soft copy and dims it. */
function title(width: number, height: number) {
  const copies: number[][] = [];
  const fills: number[][] = [];
  const ctx = {
    save() {},
    restore() {},
    drawImage: (_: unknown, ...at: number[]) => copies.push(at),
    fillRect: (...at: number[]) => fills.push(at),
  };
  setFrame({ ctx, run: {}, screen: { width, height, safe: [0, 0, 0, 0] } } as unknown as Frame);
  const box = titleBox();
  surround({} as CanvasImageSource, box);
  return { box, copies, fills };
}

test('on a 16∶9 screen the title is the reference, with nothing around it', () => {
  assert.deepEqual(title(768, 432), { box: { x: 0, y: 0, w: 768, h: 432 }, copies: [], fills: [] });
});

test('on a 2∶1 screen the title covers it, a little cut at the top and the bottom, with nothing around it', () => {
  assert.deepEqual(title(864, 432), { box: { x: 0, y: -27, w: 864, h: 486 }, copies: [], fills: [] });
});

test('a wider screen cuts no more than 7.5% of the title at the top and the bottom, and the soft copy fills the sides', () => {
  const { box, copies, fills } = title(960, 432);
  assert.ok(box.x > 0);
  assert.equal(Math.round((-box.y / box.h) * 1000), 75);
  assert.deepEqual(copies, [[0, -54, 960, 540]]);
  assert.deepEqual(fills, [[0, 0, 960, 432]]);
});

test('a 4∶3 screen cuts no more than 5% of the title at each side, and the soft copy fills above and below', () => {
  const { box, copies } = title(768, 576);
  assert.ok(box.y > 0);
  assert.equal(Math.round((-box.x / box.w) * 1000), 50);
  assert.deepEqual(copies, [[-128, 0, 1024, 576]]);
});
