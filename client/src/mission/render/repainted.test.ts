import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAM, made, picture } from './rendererForTests.ts';
import { repainted } from './repainted.ts';

class Canvas {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => ({
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  });
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

test('a crowd whose every pose changed is sent from memory, with no pass of the GPU for any of them', async () => {
  const { g, uploads, sent, copies, submitted } = await made();
  const crowd = Array.from({ length: 70 }, () => repainted(4, 2));
  const paint = () => {
    g.begin(CAM, true);
    for (const [i, each] of crowd.entries()) g.sprite(each, i, 0, -20, 1, 1);
    g.end();
  };
  paint();
  assert.equal(sent.length, 70 * 3);
  assert.deepEqual(
    sent.slice(0, 3).map(([, level, size]) => [level, size]),
    [
      [0, [4, 2]],
      [1, [2, 1]],
      [2, [1, 1]],
    ],
  );
  paint();
  assert.equal(sent.length, 70 * 3, 'nobody moved');
  g.dirty(crowd[3]!);
  paint();
  assert.equal(sent.length, 71 * 3);
  assert.deepEqual([uploads.length, copies.length], [0, 0]);
  assert.ok(submitted.every((buffers) => buffers.length === 1));
  // A picture the GPU keeps is still copied and shrunk there.
  g.begin(CAM, true);
  g.sprite(picture('drawn once'), 0, 0, -20, 1, 1);
  g.end();
  assert.deepEqual([uploads.length, copies.length], [1, 2]);
});
