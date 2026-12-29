import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ART, artAt } from '../platform/art.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { marketDay } from '../../../shared/crew/marketLimits.ts';
import { retryMs } from '../mission/fetch.ts';
import { presets } from '../../../shared/crew/marketBanners.ts';
import { defaults } from '../../../shared/crew/look.ts';
import { itemCell, itemSide } from '../platform/loot.ts';
import { CourtRack, courtSamples } from './courtSamples.ts';
import { marketStock } from './marketStock.ts';

test('public displays draw just today’s Market samples and request no weapons without a pledge', async (context) => {
  const oldFetch = globalThis.fetch;
  const oldBitmap = globalThis.createImageBitmap;
  const oldCanvas = globalThis.OffscreenCanvas;
  context.after(() => {
    globalThis.fetch = oldFetch;
    globalThis.createImageBitmap = oldBitmap;
    globalThis.OffscreenCanvas = oldCanvas;
  });
  const marksUrl = artAt('pause/glyphs');
  const iconsUrl = artAt('mission/items/icons');
  const requested: string[] = [];
  const crops: number[][] = [];
  const released: string[] = [];
  let missing = '';
  let markWidth = 512;
  const native = 192;
  globalThis.fetch = (url) => {
    assert.ok(typeof url === 'string');
    requested.push(url);
    return Promise.resolve(url === missing ? new Response(null, { status: 404 }) : new Response(url));
  };
  globalThis.createImageBitmap = (async (blob: Blob) => {
    const url = await blob.text();
    return {
      width: url === marksUrl ? markWidth : 41 * native,
      height: url === marksUrl ? 320 : native,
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
    assert.deepEqual(requested.splice(0), [marksUrl, iconsUrl]);
    const parts = marketStock('black', time).items;
    const materials = marketStock('tailor', time).items.filter((item) => item.kind === 'material');
    assert.deepEqual(
      samples.rack.map((lot) => lot.item),
      parts,
    );
    assert.deepEqual(
      samples.materials.map((lot) => lot.item),
      materials,
    );
    assert.ok([...samples.materials, ...samples.rack].every((lot) => lot.picture));
    assert.ok(!('weapons' in samples || 'names' in samples));
    assert.equal(samples.outfitId, stock.items.at(-2)?.id);
    assert.equal(samples.uniform, stock.items.at(-2)?.name);
    assert.equal(samples.emblem, glyph.name);
    assert.ok(samples.glyph);
    assert.equal(samples.resetsAt, stock.resetsAt);
    assert.deepEqual(crops.splice(0), [
      [glyph.id * 32, presets[glyph.id]![1] * 32, 32, 32, 0, 0, 32, 32],
      ...[...parts, ...materials].map((item) => {
        assert.ok(item.kind === 'part' || item.kind === 'skin' || item.kind === 'material');
        const x = (itemCell(item.id, 'tier' in item ? item.tier : 0) / itemSide) * native;
        return [x, 0, native, native, 0, 0, native, native];
      }),
    ]);
    assert.deepEqual(released.splice(0), [marksUrl, iconsUrl]);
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
  assert.deepEqual(released, [iconsUrl, marksUrl, iconsUrl]);
});

test('the fitted sample follows the viewer and recovers when an in-flight clock change is superseded', async (context) => {
  const oldFetch = globalThis.fetch;
  const oldNow = Date.now;
  context.after(() => {
    globalThis.fetch = oldFetch;
    Date.now = oldNow;
  });
  globalThis.fetch = () => Promise.resolve(new Response(null, { status: 404 }));
  Date.now = () => 100;
  const samples = await courtSamples(Date.now());
  const outfits: number[] = [];
  const panels: string[] = [];
  const rack = new CourtRack(
    samples,
    (art) => panels.push(art.uniform),
    (look) => {
      outfits.push(look!.outfit);
      return {} as OffscreenCanvas;
    },
  );
  const look = { ...defaults };
  rack.follow(look);
  rack.follow({ ...look, outfit: 0 });
  assert.deepEqual(outfits, [samples.outfitId]);
  look.hair++;
  rack.follow(look);
  const signal = { kind: 'envoy', action: 'stock', id: 'convenience' } as const;
  rack.follow(look, null, { ...signal, ahead: 86_400_000 });
  rack.follow(look, null, { ...signal, ahead: 0 });
  await new Promise((resolve) => setImmediate(resolve));
  rack.follow(look);
  assert.deepEqual(panels, [samples.uniform, samples.uniform, '', samples.uniform]);
  assert.equal(rack.changed, false);
  rack.reset();
  rack.follow(look);
  assert.equal(rack.changed, true);
});

test('a failed shelf image retries in place without blanking or losing the other shipment art', async (context) => {
  const { fetch, createImageBitmap, OffscreenCanvas } = globalThis;
  const originalNow = Date.now;
  context.after(() => {
    Object.assign(globalThis, { fetch, createImageBitmap, OffscreenCanvas });
    Date.now = originalNow;
  });
  let time = 0;
  Date.now = () => time;
  let requests = 0;
  globalThis.fetch = (url) => {
    requests++;
    assert.ok(typeof url === 'string');
    return Promise.resolve(new Response(url));
  };
  globalThis.createImageBitmap = (async (blob: Blob) => {
    const mark = (await blob.text()) === artAt('pause/glyphs');
    if (mark === (time === 0)) throw Error('image unavailable');
    return { width: mark ? 512 : 41 * 192, height: mark ? 320 : 192, close() {} };
  }) as unknown as typeof createImageBitmap;
  globalThis.OffscreenCanvas = class {
    readonly getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return this;
    };
    drawImage() {}
  } as unknown as typeof OffscreenCanvas;
  const initial = await courtSamples(time);
  assert.equal(initial.glyph, null);
  const shown: boolean[] = [];
  const rack = new CourtRack(
    initial,
    (art) => {
      assert.equal(art.rack?.[0]?.picture, initial.rack[0]!.picture);
      assert.ok(art.materials?.every((lot) => lot.picture));
      shown.push(!!art.glyph);
    },
    () => assert.fail('no viewer'),
  );
  rack.follow(undefined);
  time = retryMs - 1;
  rack.follow(undefined);
  assert.equal(requests, 2);
  time++;
  rack.follow(undefined);
  await new Promise((resolve) => setImmediate(resolve));
  rack.follow(undefined);
  time += retryMs;
  rack.follow(undefined);
  assert.deepEqual(shown, [false, true]);
  assert.equal(requests, 4);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('every pledged shelf decodes only its two issued frames from the deployed catalog', async (context) => {
    const { fetch, createImageBitmap, OffscreenCanvas } = globalThis;
    context.after(() => {
      Object.assign(globalThis, { fetch, createImageBitmap, OffscreenCanvas });
    });
    const catalog = readFileSync(join(stage, ART['mission/arms/catalog'][0]), 'utf8');
    const { fits } = JSON.parse(catalog) as { fits: Record<string, string> };
    const decoded: string[] = [];
    globalThis.fetch = (url) => {
      assert.ok(typeof url === 'string');
      return Promise.resolve(new Response(url === artAt('mission/arms/catalog') ? catalog : url));
    };
    globalThis.createImageBitmap = (async (blob: Blob) => {
      if (blob.type === 'image/png') {
        decoded.push(Buffer.from(await blob.arrayBuffer()).toString('base64'));
        return { width: 128, height: 56, close() {} };
      }
      const mark = (await blob.text()) === artAt('pause/glyphs');
      return { width: mark ? 512 : 41 * 192, height: mark ? 320 : 192, close() {} };
    }) as unknown as typeof createImageBitmap;
    let profiles = 0;
    globalThis.OffscreenCanvas = class {
      readonly canvas = this;
      readonly width = 128;
      readonly height = 56;
      readonly getContext = (kind: string) => {
        assert.equal(kind, '2d');
        return this;
      };
      drawImage() {}
      clearRect() {}
      getImageData(_left: number, _top: number, width: number, height: number) {
        assert.deepEqual([width, height], [128, 56]);
        profiles++;
        return { data: new Uint8ClampedArray(width * height * 4) };
      }
    } as unknown as typeof OffscreenCanvas;
    for (const pledge of factions) {
      const frames = new Set<string>();
      for (let day = 0; day < 15; day++) {
        const art = await courtSamples(day * marketDay, pledge);
        assert.equal(decoded.length, 2);
        assert.equal(profiles, 2, 'only the two issued weapon profiles go through the palette');
        profiles = 0;
        for (const { item, picture } of art.rack.slice(0, 2)) {
          assert.ok(item.kind === 'weapon' && picture);
          assert.equal(item.id, pledge);
          frames.add(item.name);
          const large = item.variant === 9 && fits[item.name + '/001'];
          assert.ok(decoded.shift() === (large || fits[item.name + '/000']), item.name);
        }
      }
      assert.equal(frames.size, 5);
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
