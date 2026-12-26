import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artAt } from '../platform/art.ts';
import { presets } from '../../../shared/crew/marketBanners.ts';
import { courtSamples } from './courtSamples.ts';
import { marketStock } from './marketStock.ts';

test('public displays draw just today’s Market samples and never load a public Armory rack', async (context) => {
  const oldFetch = globalThis.fetch;
  const oldBitmap = globalThis.createImageBitmap;
  const oldCanvas = globalThis.OffscreenCanvas;
  context.after(() => {
    globalThis.fetch = oldFetch;
    globalThis.createImageBitmap = oldBitmap;
    globalThis.OffscreenCanvas = oldCanvas;
  });
  const marksUrl = artAt('pause/glyphs');
  const requested: string[] = [];
  const crops: number[][] = [];
  const released: string[] = [];
  let missing = '';
  let markWidth = 512;
  globalThis.fetch = (url) => {
    assert.ok(typeof url === 'string');
    requested.push(url);
    return Promise.resolve(url === missing ? new Response(null, { status: 404 }) : new Response(url));
  };
  globalThis.createImageBitmap = (async (blob: Blob) => {
    const url = await blob.text();
    return {
      width: markWidth,
      height: 320,
      close: () => released.push(url),
    };
  }) as unknown as typeof createImageBitmap;
  globalThis.OffscreenCanvas = class {
    imageSmoothingEnabled = true;
    readonly getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return this;
    };
    drawImage(_sheet: ImageBitmap, ...coords: number[]) {
      assert.equal(this.imageSmoothingEnabled, false);
      crops.push(coords);
    }
  } as unknown as typeof OffscreenCanvas;
  for (let time = 0, i = 0; i < 45; i++) {
    const stock = marketStock('convenience', time);
    const glyph = stock.items.at(-1)!;
    assert.ok(glyph.kind === 'glyph');
    const samples = await courtSamples(time);
    assert.deepEqual(requested.splice(0), [marksUrl]);
    assert.ok(!('weapons' in samples || 'names' in samples));
    assert.equal(samples.outfitId, stock.items.at(-2)?.id);
    assert.equal(samples.uniform, stock.items.at(-2)?.name);
    assert.equal(samples.emblem, glyph.name);
    assert.ok(samples.glyph);
    assert.equal(samples.resetsAt, stock.resetsAt);
    assert.deepEqual(crops.splice(0), [[glyph.id * 32, presets[glyph.id]![1] * 32, 32, 32, 0, 0, 32, 32]]);
    assert.deepEqual(released.splice(0), [marksUrl]);
    time = samples.resetsAt;
  }
  missing = marksUrl;
  const noGlyphs = await courtSamples(0);
  assert.equal(noGlyphs.glyph, null);
  assert.equal(noGlyphs.uniform, marketStock('convenience', 0).items.at(-2)!.name);
  missing = '';
  markWidth = 320; // Earlier framed emblems cannot fill the bare 16-column strip.
  const oldArt = await courtSamples(0);
  assert.equal(oldArt.glyph, null);
  assert.deepEqual(released, [marksUrl]);
});
