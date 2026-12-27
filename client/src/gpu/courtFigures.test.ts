import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURT_LIMIT, courtLayers } from './courtFigures.ts';
import { sprites } from './raumCards.ts';
import type { City } from './raumData.ts';
import { lens } from './raumPath.ts';

test('Sol Court keeps the cinematic layer clear and uploads only changed commander cells', () => {
  const writes: number[] = [];
  const queue = {
    copyExternalImageToTexture(_source: unknown, { origin }: { origin: [number, number, number] }, size: number[]) {
      assert.deepEqual(size, [48, 64]);
      writes.push(origin[2]);
    },
  } as unknown as GPUQueue;
  const place = courtLayers(queue, {} as GPUTexture);
  const others = Array.from({ length: COURT_LIMIT + 1 }, (_unused, index) => ({
    id: 'peer-' + index,
    x: index,
    z: -3,
    portrait: { width: 48, height: 64 } as OffscreenCanvas,
    revision: 1,
  }));
  const first = place(others);
  assert.equal(first.length, COURT_LIMIT);
  assert.equal(new Set(writes).size, COURT_LIMIT);
  assert.ok(writes.every((layer) => layer > 0 && layer <= COURT_LIMIT));
  writes.length = 0;
  const still = others.slice(0, COURT_LIMIT).reverse();
  still[0]!.x += 1;
  assert.equal(place(still)[0]!.layer, first.at(-1)!.layer);
  assert.deepEqual(writes, []);
  still[1]!.revision++;
  const moved = place(still);
  assert.deepEqual(writes, [moved[1]!.layer]);
  writes.length = 0;
  const replacement = place(others.slice(1));
  assert.equal(replacement.at(-1)!.layer, first[0]!.layer);
  assert.deepEqual(writes, [first[0]!.layer]);
});

test('the same commander cell casts with the body and plants its boots in the blended pass', () => {
  const city = { people: [], movers: [], flora: [], glows: [] } as unknown as City;
  const cards = sprites(city, 1, 1);
  const cam = lens([0, 1.6, 0], 0, 0, 0, 1);
  const { cut, solid, shadow, data } = cards(cam, 60, new Map(), '', [
    { x: 0, z: -3, layer: 4 },
    { x: 0, z: 3, layer: 5 },
    { x: 0, z: 0, layer: 6 },
  ]);
  assert.equal(solid - cut, 6);
  assert.equal(shadow - solid, 6);
  for (let i = cut; i < solid; i++) {
    assert.deepEqual([...data.subarray(i * 12 + 3, i * 12 + 7)], [0, 0, 1, 4]);
    assert.equal(data[i * 12 + 11], 33);
  }
  assert.equal(data[solid * 12 + 11], 15);
  assert.deepEqual([...data.subarray(solid * 12 + 3, solid * 12 + 9)], [0, 48, 4, 1, 24, 63]);
});

test('Layer ownership survives a failed upload, a duplicate, a canvas replacement and complete eviction', () => {
  const writes: number[] = [];
  let fail = true;
  const queue = {
    copyExternalImageToTexture(_source: unknown, { origin }: { origin: [number, number, number] }) {
      if (fail) throw Error('Failed copy');
      writes.push(origin[2]);
    },
  } as unknown as GPUQueue;
  const place = courtLayers(queue, {} as GPUTexture);
  const peer = { id: 'pilot', x: 3, z: 4, portrait: { width: 48, height: 64 } as OffscreenCanvas };
  assert.throws(() => place([peer]), /Failed copy/);
  fail = false;
  assert.deepEqual(
    place([
      { ...peer, id: 'bad', x: NaN },
      { ...peer, id: 'detached', portrait: { width: 0, height: 0 } as OffscreenCanvas },
      peer,
      { ...peer, x: 7 },
    ]),
    [{ x: 3, z: 4, layer: 1 }],
  );
  place([peer]);
  place([{ ...peer, portrait: { width: 48, height: 64 } as OffscreenCanvas }]);
  assert.deepEqual(place([]), []);
  place([peer]);
  assert.deepEqual(writes, [1, 1, 1]);
});
