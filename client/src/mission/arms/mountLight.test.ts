import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishMount } from './mountLight.ts';
import { refineReady } from './readyEdges.ts';

test('only the outside of the assembled fitting has a black edge, one half-texel wide', () => {
  const black = 0xff0c0906,
    steel = 0xff7a7365;
  const src = new Uint32Array(49).fill(steel);
  for (let i = 0; i < 7; i++) src[i] = src[42 + i] = src[7 * i] = src[7 * i + 6] = black;
  src[24] = black;
  const guard = new Uint8Array(81);
  guard.fill(255, 73, 80);
  const data = new Uint8ClampedArray(14 * 14 * 4);
  refineReady(new Uint8ClampedArray(src.buffer), 7, 7, data);
  finishMount(data, 14, 14, guard, { zoom: 1 });
  const pixels = new Uint32Array(data.buffer);
  assert.equal(pixels[6], black);
  assert.notEqual(pixels[14 + 6], black);
  assert.notEqual(pixels[13 * 14], black, 'the outer corner of the mounting foot meets the rail');
  assert.equal(pixels[14 * 6 + 6], black, 'a black screw within the fitting stays black');
  for (const y of [12, 13])
    for (let x = 2; x < 12; x++) {
      const c = pixels[14 * y + x]!;
      assert.equal(c >>> 24, 255);
      assert.notEqual(c, black, 'the rail continues under the bottom of the cropped tile');
      assert.ok((c & 255) < (pixels[14 * 9 + x]! & 255), 'the foot still casts a shadow');
    }
});

test('a sealed Meridian turns with the receiver and stays off the lamp mask', () => {
  const sheet = new Uint8ClampedArray(18 * 18 * 4);
  for (let i = 0; i < 324; i++) {
    const d = (i % 18) + Math.floor(i / 18);
    sheet.set([10, 30, 25, d === 7 ? 175 : d === 8 ? 90 : d > 27 ? 44 : 22], i * 4);
  }
  const turned = new Uint32Array(sheet.buffer.slice(0)).reverse();
  const mask = new Uint8Array(121);
  const metal = finishMount(sheet, 18, 18, mask, { zoom: 2 });
  finishMount(new Uint8ClampedArray(turned.buffer), 18, 18, mask, { zoom: 2 });
  assert.ok(metal.every((b) => !b));
  const glass = new Uint32Array(sheet.buffer);
  assert.ok(glass.every((v) => v >>> 24 === 255));
  assert.ok(new Set(glass).size >= 7);
  assert.deepEqual(turned.reverse(), glass);
});

test('silvery light follows the shoulder of a steel ledge without filling the opening', () => {
  const width = 32;
  const make = (offset: number) => {
    const pixels = new Uint32Array(width * 12);
    for (let y = 3; y < 9; y++) pixels.fill(0xff7a7365, y * width + offset, y * width + offset + 17);
    const alpha = pixels.map((c) => c >>> 24);
    const metal = finishMount(new Uint8ClampedArray(pixels.buffer), width, 12, new Uint8Array(18 * 8), { zoom: 1 });
    assert.deepEqual(
      pixels.map((c) => c >>> 24),
      alpha,
    );
    assert.deepEqual(metal, new Uint8ClampedArray(pixels.buffer));
    return pixels.slice(3 * width + offset, 3 * width + offset + 17);
  };
  const line = make(2);
  assert.deepEqual(line, make(7));
  assert.ok(line.includes(0xffeee9e4), 'a short silvery glint');
  assert.ok(line.includes(0xffbeae9c), 'a dimmer shoulder');
  assert.ok(line.includes(0xff624939), 'part of the steel remains in shade');
});
