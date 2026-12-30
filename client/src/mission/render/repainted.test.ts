import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAM, made, picture } from './rendererForTests.ts';
import { fill, repainted } from './repainted.ts';

let readBack = 0,
  imagesMade = 0;
class Canvas {
  readonly width: number;
  readonly height: number;
  private readonly context = {
    createImageData: (width: number, height: number) => {
      imagesMade++;
      return { width, height, data: new Uint8ClampedArray(4 * width * height) };
    },
    putImageData: () => undefined,
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      readBack++;
      return { data: new Uint8ClampedArray(w * h * 4).fill(255) };
    },
  };
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => this.context;
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

const crowdOf = (g: Awaited<ReturnType<typeof made>>['g'], crowd: readonly OffscreenCanvas[]) => () => {
  g.begin(CAM, true);
  for (const [i, each] of crowd.entries()) g.sprite(each, i, 0, -20, 1, 1);
  g.end();
};

test('a crowd whose every pose changed is sent from memory, with no pass of the GPU for any of them', async () => {
  const { g, uploads, sent, copies, submitted } = await made();
  const crowd = Array.from({ length: 70 }, () => repainted(32, 16));
  const paint = crowdOf(g, crowd);
  paint();
  // Its smallest copy still shows a body: the two under it would be two more things sent for each.
  assert.equal(sent.length, 70 * 3);
  assert.deepEqual(
    sent.slice(0, 3).map(([, level, size]) => [level, size]),
    [
      [0, [32, 16]],
      [1, [16, 8]],
      [2, [8, 4]],
    ],
  );
  paint();
  assert.equal(sent.length, 70 * 3, 'nobody moved');
  g.dirty(crowd[3]!);
  paint();
  assert.equal(sent.length, 71 * 3);
  assert.deepEqual([uploads.length, copies.length], [0, 0]);
  assert.ok(submitted.every((buffers) => buffers.length === 1));
  // One that is seen small has every smaller copy, as one the GPU shrinks does.
  sent.length = 0;
  crowdOf(g, [repainted(40, 40, true)])();
  assert.deepEqual(
    sent.map(([, , size]) => size[0]),
    [40, 20, 10, 5, 2, 1],
  );
  // A picture the GPU keeps is still copied and shrunk there.
  g.begin(CAM, true);
  g.sprite(picture('drawn once'), 0, 0, -20, 1, 1);
  g.end();
  assert.deepEqual([uploads.length, copies.length], [1, 2]);
});

test('a pose filled from pixels is never read back, and only what it or the last one paints is sent', async () => {
  const { g, sent } = await made();
  const body = repainted(32, 16);
  const paint = crowdOf(g, [body]);
  const dot = (x: number, y: number) => fill(body, (pixels) => void (pixels[y * 32 + x] = 0xff00ff00));
  const sizes = () => sent.splice(0).map(([, , size]) => size);
  readBack = 0;
  dot(1, 1);
  paint();
  assert.deepEqual(sizes(), [
    [4, 4],
    [2, 2],
    [1, 1],
  ]);
  // The next one lies further along: the texture is cleared where the last was.
  dot(9, 1);
  g.dirty(body);
  paint();
  assert.deepEqual(sizes()[0], [12, 4]);
  dot(9, 1);
  g.dirty(body);
  paint();
  assert.deepEqual(sizes()[0], [4, 4]);
  assert.equal(readBack, 0);
  // What is drawn over the pixels is only on the canvas, so that is read.
  fill(
    body,
    () => undefined,
    () => undefined,
  );
  g.dirty(body);
  paint();
  assert.deepEqual([sizes()[0], readBack], [[32, 16], 1]);
});

test('a picture painted again before it is sent paints over its own pixels', () => {
  const [body, other] = [repainted(8, 8), repainted(8, 8)];
  imagesMade = 0;
  fill(body, (pixels) => pixels.fill(0xff0000ff));
  assert.ok(fill(body, (pixels) => pixels.every((pixel) => pixel === 0)));
  assert.equal(imagesMade, 1);
  fill(other, () => undefined);
  assert.equal(imagesMade, 2, 'another picture has its own');
});
