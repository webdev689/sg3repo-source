import assert from 'node:assert/strict';
import { test } from 'node:test';
import { surround, text, titleBox, vignette } from './draw.ts';
import { setFrame, type Frame } from './frame.ts';

/** The strengths the darkened corners were painted with. */
const painted: string[] = [];
// The soft copy and the darkened corners are painted on canvases of their own; only their calls are stubbed.
globalThis.OffscreenCanvas = class {
  readonly width: number;
  readonly height: number;
  readonly canvas = this;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => this;
  drawImage() {}
  setTransform() {}
  fillRect() {}
  createRadialGradient = () => ({ addColorStop: (at: number, color: string) => at === 1 && painted.push(color) });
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

test('the darkened corners are painted once for a screen and a strength, and laid over the layer pixel for pixel', () => {
  const laid: unknown[][] = [];
  /** One frame on a layer of two pixels to each of the screen's. */
  const frame = (width: number, height: number, strength?: number) => {
    let [a, d] = [2, 2];
    const ctx = {
      ...{ save() {}, restore() {}, resetTransform() {} },
      scale: (x: number, y: number) => ([a, d] = [a * x, d * y]),
      getTransform: () => ({ a, b: 0, c: 0, d, e: 0, f: 0 }),
      drawImage: (still: OffscreenCanvas, ...at: number[]) => laid.push([still.width, still.height, ...at]),
    };
    setFrame({ ctx, run: {}, screen: { width, height, safe: [0, 0, 0, 0] } } as unknown as Frame);
    vignette(strength);
  };
  for (const [width, height, strength] of [
    [768, 432, 0.61],
    [768, 432, 0.61],
    [768, 432, 0.52],
    [768, 576, 0.52],
    [768, 576, 0.52],
  ] as const)
    frame(width, height, strength);
  assert.deepEqual(painted, ['rgba(2,4,10,0.61)', 'rgba(2,4,10,0.52)', 'rgba(2,4,10,0.52)']);
  assert.deepEqual(laid, [
    [1536, 864, 0, 0],
    [1536, 864, 0, 0],
    [1536, 864, 0, 0],
    [1536, 1152, 0, 0],
    [1536, 1152, 0, 0],
  ]);
});

test('canvas readings keep a fixed width fallback alongside headings and labels', () => {
  const calls: string[] = [];
  const ctx = { font: '', fillText: () => calls.push(ctx.font) };
  setFrame({ ctx, run: {}, screen: { width: 768, height: 432, safe: [0, 0, 0, 0] } } as unknown as Frame);
  text('TASKS', 0, 0, 16, undefined, 'left', 'Barlow');
  text('YOU', 0, 0, 11, undefined, 'left', 'Space');
  text('180°', 0, 0, 13);
  assert.deepEqual(calls, ['16px Barlow, sans-serif', '11px Space, sans-serif', '13px DM, monospace']);
});
