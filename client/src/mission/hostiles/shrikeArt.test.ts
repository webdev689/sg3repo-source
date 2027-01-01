import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginShrike, shrikeFrame, shrikeLock } from './shrikeArt.ts';
import { exposure } from './lattice.ts';
import { latticeLook } from './appearance.ts';
import { h, shrikeInk, w } from './shrikeInk.ts';

class Canvas {
  readonly width = w;
  readonly height = h;
  pixels = new Uint32Array(w * h);
  readonly getContext = () => ({
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData: (image: ImageData) => this.pixels.set(new Uint32Array(image.data.buffer)),
    getImageData: () => assert.fail('A moving flyer triggered canvas readback'),
  });
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

const pixels = (frame: ReturnType<typeof shrikeFrame>) => (frame.picture as unknown as Canvas).pixels;
function hash(pixels: Uint32Array, shape = false) {
  let a = 0;
  for (const v of pixels) a = Math.imul(a ^ (shape ? Number(!!v) : v), 0x1000193);
  return a;
}

test('Shrike morphs change the silhouette, keep all eight views inside the cel and land together', () => {
  beginShrike(0xabcde);
  const shapes = new Set<number>();
  for (const morph of [0, 1, 2]) {
    shapes.add(hash(pixels(shrikeFrame(8, morph, 'idle', 0, 0)), true));
    const rows = new Set<number>();
    for (let dir = 0; dir < 8; dir++) {
      const flying = shrikeFrame(8, morph, 'fly', 0.25, dir);
      rows.add(hash(pixels(flying)));
      for (const clip of ['fly', 'charge', 'hurt', 'death'] as const) {
        const frame = shrikeFrame(8, morph, clip, clip === 'death' ? 1 : 0.25, dir);
        const cell = pixels(frame);
        assert.equal(cell.subarray(0, w).some(Boolean), false);
        assert.equal(cell.subarray(-w).some(Boolean), false);
        for (let j = 0; j < h; j++) assert.equal(cell[j * w]! | cell[(j + 1) * w - 1]!, 0);
        if (clip === 'death') assert.equal(Math.floor(cell.findLastIndex(Boolean) / w), 77);
      }
    }
    assert.equal(rows.size, 8);
  }
  assert.equal(shapes.size, 3);
});

test('wings cycle independently of draws, the eye locks on the exact room boundary', () => {
  beginShrike(1847);
  const phases = new Set<number>();
  for (let i = 0; i < 8; i++) phases.add(hash(pixels(shrikeFrame(3, 1, 'fly', i / 8, 1))));
  assert.equal(phases.size, 8);
  const tracking = shrikeFrame(3, 1, 'charge', shrikeLock - 0.001, 0);
  const locked = shrikeFrame(3, 1, 'charge', shrikeLock, 0);
  const heat = (cell: Uint32Array) =>
    cell.reduce((count, p) => count + Number((p & 255) >= 246 && ((p >>> 8) & 255) > 160), 0);
  assert(heat(pixels(locked)) > heat(pixels(tracking)) + 60);
  assert.deepEqual(locked.core, tracking.core);
  const [x, y] = locked.core;
  assert.equal(pixels(locked)[y * w + x]! >>> 24, 255);
});

test('the charge socket follows the one-pixel pupil in both profiles and the three-quarter views', () => {
  beginShrike(1847);
  for (const morph of [0, 1, 2]) {
    for (const dir of [1, 2, 6, 7]) {
      const frame = shrikeFrame(3, morph, 'charge', 0.5, dir);
      const [x, y] = frame.core;
      const cell = pixels(frame);
      const { white } = shrikeInk(cell, latticeLook(1847, 'shrike', 3));
      assert.equal(cell[y * w + x], white >>> 0);
    }
  }
});

test('the same run and spawn survive eviction, no texture upload on a repeat', () => {
  let dirty = 0;
  const g = {
    dirty() {
      dirty++;
    },
  };
  const pose = (id: number) => shrikeFrame(id, 2, 'idle', 0.25, 0, g);
  beginShrike(93);
  const first = pose(77);
  const expected = pixels(first).slice();
  const stamp = exposure(first.picture);
  assert(stamp !== undefined);
  const before = dirty;
  assert.equal(pose(77).picture, first.picture);
  assert.equal(dirty, before);
  const shapes = new Set<number>();
  const pictures = new Set<OffscreenCanvas>();
  for (let i = 0; i < 110; i++) {
    const frame = pose(500 + i);
    pictures.add(frame.picture);
    shapes.add(hash(pixels(frame), true));
  }
  assert(shapes.size > 90);
  assert(pictures.size <= 96);
  assert(dirty > before);
  assert.notEqual(stamp, exposure(first.picture));
  assert.deepEqual(pixels(pose(77)), expected);
  beginShrike(94);
  assert.notEqual(hash(pixels(pose(77))), hash(expected));
  beginShrike(93);
  assert.deepEqual(pixels(pose(77)), expected);
});
