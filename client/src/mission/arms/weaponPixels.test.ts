import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skinned } from '../../platform/armory.ts';
import { metalTones } from './reloadLight.ts';
import { bodyRamp, weaponPixels } from './weaponPixels.ts';

const bytes = (pixels: Uint32Array) => new Uint8ClampedArray(pixels.buffer);
const surface = metalTones();
const plate = surface.get(0xff645043)!.flat;
const dark = surface.get(0xff0b0605)!.flat;
const plain = (c: number) => {
  const row = Uint32Array.of(c, c);
  weaponPixels(bytes(row), 2, 'ready');
  return row[0]!;
};

test('a flat face has one tone right up to a bevel, with softer internal seams', () => {
  const pixels = new Uint32Array(80).fill(plate);
  const white = surface.get(0xffece4e0)!.flat;
  pixels.fill(dark, 0, 10);
  pixels[34] = dark;
  pixels[46] = white;
  pixels[52] = pixels[53] = white;
  weaponPixels(bytes(pixels), 10, 'ready');
  const face = pixels[21]!;
  assert.notEqual(face, plate);
  assert.ok((face & 255) < ((face >>> 16) & 255), 'a cold steel face');
  assert.ok((pixels[34]! & 255) > (pixels[4]! & 255));
  assert.ok((pixels[34]! & 255) < (face & 255));
  assert.equal(pixels[46], face);
  assert.equal(pixels[52], pixels[53]);
  assert.ok((pixels[53]! & 255) > (face & 255));
  assert.ok(pixels.subarray(10, 30).every((c) => c === face));
});

test('the ready and moving material keys resolve to the same colour on each finish', () => {
  for (const skin of [undefined, 'solar', 'glacier', 'dusk'] as const) {
    for (const [key, tone] of surface) {
      const pose = Uint32Array.of(key, key);
      const ready = Uint32Array.of(tone.flat, tone.flat);
      weaponPixels(bytes(pose), 2, 'reload', skin);
      weaponPixels(bytes(ready), 2, 'ready', skin);
      assert.deepEqual(ready, pose);
      assert.equal(pose[0], skin ? skinned(plain(tone.flat), skin) >>> 0 : plain(tone.flat));
    }
  }
});

test('the charge mask, translucent smoke, trim and clear space keep their original coverage and colour', () => {
  const src = Uint32Array.of(plate, plate, 0xff72c409, 0x7fffffff, plate, plate, 0, plate);
  const out = src.slice();
  weaponPixels(bytes(out), 4, 'ready', undefined, Uint8Array.of(1, 0));
  assert.deepEqual(out.slice(0, 7), src.slice(0, 7));
  assert.notEqual(out[7], plate);
});

test('the four kinds of reflected muzzle light stay on the new base during a shot', () => {
  const radiance = (c: number, tint: number[], age: number) => {
    const p = Uint32Array.of(c);
    const data = bytes(p);
    const gain = (Math.max(data[0]!, data[1]!, data[2]!) - 16) / 104;
    for (let j = 0; j < 3; j++) {
      const b = data[j]!;
      data[j] = b + ((254 - b) * gain * tint[j]!) / 4;
      data[j] = Math.round(b * (age / 74) + data[j]! * (1 - age / 74));
    }
    return p[0]!;
  };
  for (const tint of [
    [0.065, 0.67, 0.32],
    [0.74, 0.11, 0.08],
    [0.08, 0.38, 0.68],
    [0.58, 0.29, 0.07],
  ]) {
    for (const age of [0, 17, 49]) {
      const p = Uint32Array.of(radiance(plate, tint, age), 0);
      weaponPixels(bytes(p), 2, 'ready', undefined, undefined, age);
      assert.ok((p[0]! & 255) >= (plain(plate) & 255));
      assert.notEqual(p[0], plain(plate));
    }
  }
});

test('heavy steel uses the same eight shades with half steps between them', () => {
  const rgb = (c: number) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255] as const;
  const steel = [...surface.entries()].slice(0, 8);
  const row = steel.flatMap(([key]) => [rgb(key), rgb(key)]);
  const ramp = bodyRamp(row);
  for (const [i, [key]] of steel.entries()) {
    const p = Uint32Array.of(key, key);
    weaponPixels(bytes(p), 2, 'reload');
    assert.deepEqual(ramp[2 * i], rgb(p[0]!));
  }
  const gauge = row.map(() => rgb(0xff72c409));
  assert.deepEqual(bodyRamp(gauge), gauge);
});

test('a long steel ledge gets a stepped glint that follows the piece in ready and reload', () => {
  const w = 28;
  const edge = (offset: number, pose: boolean) => {
    const pixels = new Uint32Array(w * 10);
    const original = (c: number) => (pose ? c : surface.get(c)!.flat);
    for (let y = 1; y <= 8; y++)
      pixels.fill(original(y < 4 ? 0xff1d130e : 0xff645043), y * w + offset, y * w + offset + 17);
    weaponPixels(bytes(pixels), w, pose ? 'reload' : 'ready');
    return Array.from({ length: 5 }, (_, dy) => pixels.slice((4 + dy) * w + offset, (4 + dy) * w + offset + 17));
  };
  const resting = edge(3, false);
  assert.deepEqual(edge(6, false), resting);
  assert.deepEqual(edge(3, true), resting);
  const rim = resting[0]!;
  assert.equal(rim[2], rim[3]);
  assert.ok((rim[2]! & 255) > (rim[5]! & 255));
  assert.ok((rim[5]! & 255) > (rim[10]! & 255));
  assert.ok(resting[4]!.every((c) => c === plain(plate)));
});

test('short pins, masked charge strips and adjacent rows do not become bevels', () => {
  const w = 18;
  const short = new Uint32Array(w * 12);
  for (let y = 0; y < 12; y++) {
    short.fill(dark, y * w + 2, y * w + 6);
    short.fill(plate, y * w + 6, y * w + 12);
  }
  const covered = short.slice();
  const mask = new Uint8Array((w * 12) / 4).fill(1);
  weaponPixels(bytes(covered), w, 'ready', undefined, mask);
  assert.deepEqual(covered, short);
  const pin = Uint32Array.of(0, dark, dark, dark, dark, 0, 0, plate, plate, plate, plate, 0, 0, 0, 0, 0, 0, 0);
  weaponPixels(bytes(pin), 6, 'ready');
  assert.ok(pin.subarray(7, 11).every((c) => c === plain(plate)));
  const edge = new Uint32Array(12 * 12).fill(plate);
  for (let y = 0; y < 12; y++) edge[y * 12 + 11] = dark;
  weaponPixels(bytes(edge), 12, 'ready');
  assert.ok(edge.every((c, i) => i % 12 === 11 || c === plain(plate)));
});
