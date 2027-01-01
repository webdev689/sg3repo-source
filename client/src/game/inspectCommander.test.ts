import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { load, rig } from '../mission/crew/atlas.ts';
import { style } from '../mission/crew/look.ts';
import { facing, pivot, turn, wardrobe, width } from '../mission/crew/native.ts';
import { character } from '../mission/crew/uniform.ts';
import { artAt, ART } from '../platform/art.ts';
import { inspectCommander } from './inspectCommander.ts';

test('inspection cannot substitute a default commander for a missing account look or an unloaded rig', () => {
  assert.equal(inspectCommander(undefined), undefined);
  assert.equal(inspectCommander(style({ outfit: 1 })), undefined);
});

// Only the raster transport is simulated. The production rig draws every texel.
class Raster {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  readonly getContext = () => {
    return this;
  };
  createImageData(w: number, h: number) {
    return new Raster(w, h);
  }
  putImageData(image: ImageData) {
    this.data.set(image.data);
  }
  clearRect() {
    this.data.fill(0);
  }
  drawImage(source: Raster, ...args: number[]) {
    const [left = 0, top = 0, w = 0, h = 0, x = 0, y = 0] =
      args.length === 2 ? [0, 0, source.width, source.height, ...args] : args;
    for (let row = 0; row < h; row++) {
      const start = 4 * ((top + row) * source.width + left);
      this.data.set(source.data.subarray(start, start + 4 * w), 4 * ((y + row) * this.width + x));
    }
  }
  getImageData() {
    return this;
  }
}

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('all eight inspection cells match the selected commander’s rig and coat without turning the pause actor', async (t) => {
    const original = globalThis.OffscreenCanvas;
    globalThis.OffscreenCanvas = Raster as unknown as typeof OffscreenCanvas;
    t.after(() => {
      globalThis.OffscreenCanvas = original;
      turn(0);
    });
    t.mock.method(globalThis, 'fetch', (url: string) => {
      const key = url === artAt('mission/crew/rig') ? 'mission/crew/rig' : 'mission/crew/skin';
      return Promise.resolve(new Response(readFileSync(join(stage, ART[key][0]))));
    });
    await load();
    turn(-1);
    const look = Object.freeze(style({ hair: 5, beard: 3, skin: 1, color: 4, headset: 3, outfit: 1 }));
    const crest = { base: 3, mark: 8, tint: 0, pattern: 2, accent: 4, metal: 1 };
    for (const mark of [undefined, crest, { ...crest, mark: 13 }, undefined]) {
      const sheet = inspectCommander(look, mark)!;
      assert.deepEqual([sheet.width, sheet.height], [384, 64]);
      const native = character(rig, wardrobe(mark ? { ...look, outfit: 7 } : look), mark);
      const cells = new Uint32Array(sheet.data.buffer);
      for (let dir = 0; dir < 8; dir++) {
        const idle = native('idle', 0, dir);
        for (let row = 0; row < 64; row++) {
          const to = row * sheet.width + dir * 48;
          const from = (pivot[1] - 64 + row) * width + pivot[0] - 24;
          assert.deepEqual(cells.subarray(to, to + 48), idle.subarray(from, from + 48));
        }
      }
      assert.equal(facing, 7);
    }
    assert.equal(inspectCommander(null, crest), undefined);
  });
else test('inspection on the staged commander rig', { skip: 'needs STARGRIM_REFERENCE' });
