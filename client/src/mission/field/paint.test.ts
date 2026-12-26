import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { rand, reseed } from './kit.ts';
import { plating } from './paint.ts';

/** What is painted, in order: the pixels put down and each rectangle filled over them. */
let painted = createHash('sha256');
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    fillStyle: '',
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData: ({ data }: ImageData) => void painted.update(data),
    fillRect(...at: number[]) {
      painted.update(`${this.fillStyle} ${at.join()};`);
    },
  });
} as unknown as typeof OffscreenCanvas;

test("the wreck's plating is the reference's, texel for texel, and leaves the generator where it did", () => {
  painted = createHash('sha256');
  reseed();
  const skin = plating();
  for (let n = 0; n < 4; n++) skin(n);
  painted.update(`${rand()}`);
  assert.equal(painted.digest('hex'), 'eb54819e30f4173bf7a0f4eb87edf2b47f9fc0e70c0c62beee6b5420040095f3');
});
