import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutAtlas, fieldPlants, readPlants } from './arches.ts';
import { flora, species } from './kit.ts';
import { plant } from './understory.ts';
import { crownStart } from '../render/foliage.ts';
import type { Picture } from '../render/g.ts';

function bitmap(width: number, height: number) {
  let closes = 0;
  return {
    image: {
      width,
      height,
      close() {
        closes++;
      },
    } as unknown as ImageBitmap,
    closes: () => closes,
  };
}

test('a failed herbarium or tree download releases the other image even when it completes later', async () => {
  const before = flora.slice();
  for (const first of [true, false]) {
    const decoded = bitmap(768, 576);
    const missing = Promise.reject(new Error('offline'));
    const late = new Promise<ImageBitmap>((resolve) => setTimeout(() => resolve(decoded.image), 2));
    await assert.rejects(first ? readPlants(missing, late) : readPlants(late, missing), /offline/);
    assert.equal(decoded.closes(), 1);
    assert.deepEqual(flora, before);
  }
});

test('malformed art leaves the entire previous planting intact and two retries still install only twelve entries', async () => {
  const original = globalThis.OffscreenCanvas;
  const previous = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  const good = flora.slice();
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({ drawImage() {} });
  } as unknown as typeof OffscreenCanvas;
  try {
    for (const bad of [true, false]) {
      const herbs = bitmap(bad ? 300 : 640, 576);
      const trees = bitmap(bad ? 768 : 96, 576);
      assert.throws(() => fieldPlants(herbs.image, trees.image), /herbarium|tree sheet/);
      assert.equal(herbs.closes(), 1);
      assert.equal(trees.closes(), 1);
      assert.deepEqual(flora, good);
    }
    for (let n = 0; n < 2; n++) {
      await readPlants(Promise.resolve(bitmap(640, 576).image), Promise.resolve(bitmap(768, 576).image));
      assert.equal(flora.length, 12);
      assert.equal(new Set(flora).size, 10);
    }
    const slots = new Set<number>();
    const recording: number[] = [];
    for (const [i, entry] of species.entries()) {
      for (let p = 0; p < 48; p++)
        plant(
          {
            sprite(src, x, y, z, w, h, _deck, props) {
              assert.equal(src, flora[i]);
              assert.ok(typeof props === 'object');
              assert.equal(x, p);
              assert.equal(z, -7);
              assert.ok(y < 0 && w > 0 && h === entry.meters);
              if (i % 4 === 0) {
                assert.equal(src, flora[0]);
                const index = props.cell! - crownStart;
                assert.equal(Math.floor(index / 4), i / 4);
                slots.add(index);
              } else {
                assert.notEqual(src, flora[0]);
                assert.equal(props.cell, undefined);
              }
              recording.push(i);
            },
          },
          i,
          p,
          0,
          -7,
          entry.meters,
        );
    }
    assert.equal(recording.length, 576);
    assert.equal(slots.size, 12);
  } finally {
    flora.splice(0, flora.length, ...previous);
    globalThis.OffscreenCanvas = original;
  }
});

test('a cropped page is closed on partial failure and a retry replaces the whole page', () => {
  const original = globalThis.OffscreenCanvas;
  const previous = {} as Picture;
  const bank = [previous];
  let calls = 0;
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({
      drawImage() {
        if (++calls === 2) throw new Error('second crop');
      },
    });
  } as unknown as typeof OffscreenCanvas;
  const cells = [
    [0, 0, 16, 16],
    [16, 0, 16, 16],
  ] as const;
  try {
    const bad = bitmap(32, 16);
    assert.throws(() => cutAtlas(bad.image, cells, bank), /second crop/);
    assert.equal(bad.closes(), 1);
    assert.equal(bank.length, 1);
    assert.equal(bank[0], previous);
    for (let n = 0; n < 2; n++) {
      const good = bitmap(32, 16);
      cutAtlas(good.image, cells, bank);
      assert.equal(good.closes(), 1);
      assert.equal(bank.length, cells.length);
      assert.notEqual(bank[0], previous);
    }
  } finally {
    globalThis.OffscreenCanvas = original;
  }
});
