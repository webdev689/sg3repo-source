import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { shipName, type City } from './raumData.ts';
import { carrierAtlas } from './raumDraw.ts';
import { approach } from './raumPath.ts';

const materials = { width: 1024, height: 1280 } as GPUTexture;
const atlas = () => ({ width: 1024, height: 512, data: new Uint8ClampedArray(1024 * 512 * 4) }) as ImageData;

test('Both carrier shots use the same fitted sheet, replacing only the carrier region on a registry change', () => {
  const uploads: unknown[] = [];
  const queue = {
    writeTexture(target: unknown, pixels: unknown, layout: unknown, size: unknown) {
      assert.deepEqual(target, { texture: materials, origin: [0, 768] });
      assert.deepEqual(layout, { bytesPerRow: 4096 });
      assert.deepEqual(size, { width: 1024, height: 512 });
      uploads.push(pixels);
    },
  };
  const rebakes: number[] = [];
  const fit = carrierAtlas(queue, materials, (sheet) => {
    assert.equal(sheet, materials);
    rebakes.push(uploads.length);
  });
  const commissioned = atlas();
  const pledged = atlas();
  for (const time of [3, 8, 12, 18]) {
    assert.ok(approach(time).hull);
    fit(commissioned);
  }
  fit(pledged);
  fit(pledged);
  fit(commissioned);
  assert.deepEqual(rebakes, [1, 2, 3]);
  assert.equal(uploads.length, 3);
  assert.equal(uploads[0], commissioned.data);
  assert.equal(uploads[1], pledged.data);
  assert.equal(uploads[2], commissioned.data);
});

test('An incompatible atlas cannot overwrite the city materials and a failed upload can retry', () => {
  const sheet = atlas();
  let attempts = 0;
  const queue = {
    writeTexture() {
      if (++attempts === 1) throw Error('Failed upload');
    },
  };
  let rebakes = 0;
  const rebake = () => rebakes++;
  const fit = carrierAtlas(queue, materials, rebake);
  assert.throws(() => fit({ ...sheet, height: 1024 }), /does not fit/);
  assert.throws(() => carrierAtlas(queue, { width: 1024, height: 1024 } as GPUTexture, rebake)(sheet), /does not fit/);
  assert.throws(() => fit(sheet), /Failed upload/);
  fit(sheet);
  fit(sheet);
  assert.equal(attempts, 2);
  assert.equal(rebakes, 1);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('The staged carrier is the commissioned Keel mesh and exclusively samples its fitted atlas', () => {
    const scene = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const length = scene.readUInt32LE();
    const { parts } = JSON.parse(scene.toString('utf8', 4, 4 + length)) as City;
    const start = 4 + Math.ceil(length / 4) * 4;
    const carrier = parts.find((part) => part.id === shipName);
    assert.ok(carrier);
    const tiles = readFileSync(join(stage, ART['raum/materials'][0]));
    assert.equal(tiles.readUInt32BE(16), materials.width);
    assert.equal(tiles.readUInt32BE(20), materials.height);
    type Group = { first: number; count: number; slot: string; tier: number };
    const { groups, atlas } = JSON.parse(readFileSync(join(stage, ART['mission/keel/hull-parts'][0]), 'utf8')) as {
      groups: Group[];
      atlas: { size: number[] };
    };
    assert.deepEqual(atlas.size, [1024, 512]);
    const hull = gunzipSync(readFileSync(join(stage, ART['mission/keel/hull'][0])));
    let index = 0;
    for (const group of groups) {
      if (group.slot !== 'fixed' && group.tier !== 1) continue;
      for (let i = 0; i < group.count; i++, index++) {
        const src = (group.first + i) * 20;
        const dst = start + (carrier.first + index) * 48;
        for (const offset of [0, 4, 8])
          assert.ok(Math.abs(scene.readFloatLE(dst + offset) - hull.readFloatLE(src + offset) * 19.5) < 0.00001);
        const hullU = hull.readUInt16LE(src + 12) / 65535;
        const hullV = hull.readUInt16LE(src + 14) / 65535;
        assert.ok(Math.abs(scene.readFloatLE(dst + 36) - hullU) < 1e-7);
        assert.ok(Math.abs(scene.readFloatLE(dst + 40) - (768 + 512 * hullV) / 1280) < 1e-7);
      }
    }
    assert.equal(index, carrier.count);
    for (const part of parts) {
      for (let i = 0; i < part.count; i++) {
        const material = scene.readFloatLE(start + (part.first + i) * 48 + 44);
        assert.equal(material === 21 || material === 22, part === carrier, part.id);
      }
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
