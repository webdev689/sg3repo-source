import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCAR_SIDE as side, STRIKE_AT, STRIKE_FLOATS } from '../render/strikeGround.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { Scars } from './scars.ts';

function ground() {
  const scars = new Float32Array(side * side * 2);
  const gpu = scars.slice();
  let bytes = 0;
  const field = new Scars({
    scars,
    scarred(top: number, rows: number, left: number, width: number) {
      assert.ok(top >= 0 && left >= 0 && rows > 0 && width > 0 && top + rows <= side && left + width <= side);
      bytes += rows * width * 8;
      for (let j = top; j < top + rows; j++) {
        const o = (j * side + left) * 2;
        gpu.set(scars.subarray(o, o + width * 2), o);
      }
    },
  } as StrikeLayer);
  const upload = () => {
    bytes = 0;
    field.upload();
    assert.ok(Buffer.from(gpu.buffer).equals(Buffer.from(scars.buffer)));
    return bytes;
  };
  return { field, scars, upload };
}
test('wrapped, overlapping burns survive diagonal movement and a teleport, and a reset clears pending writes', () => {
  const { field, scars, upload } = ground();
  field.hole(0, 0, 1, 0, 1, 44);
  const bytes = upload();
  assert.ok(bytes > 0 && bytes <= 24 * 24 * 8);
  assert.equal(upload(), 0);
  field.char(-0.1, 0, 2, 0.9, 0.5, 2, 91);
  field.melt(0.1, -0.2, 0.72, 3, 5);
  field.char(-55, -55, 3, 0.8, 0.15, 4, 1);
  const original = scars.slice();
  upload();
  field.follow(16, 16);
  upload();
  field.follow(-480, 512);
  assert.equal(field.burnt, false);
  assert.ok(!scars.some(Boolean));
  upload();
  field.follow(-496, 512);
  assert.equal(upload(), 0);
  field.follow(0, 0);
  assert.equal(field.burnt, true);
  assert.ok(Buffer.from(original.buffer).equals(Buffer.from(scars.buffer)));
  upload();
  field.hole(8, 3, 0, 1, 7, 11);
  field.reset();
  assert.ok(upload() > 0);
  assert.equal(field.burnt, false);
  assert.ok(!scars.some(Boolean));
});
test('off-window impacts do no GPU work and only the oldest of 4001 burns leaves the history', () => {
  const { field, upload } = ground();
  field.char(200, 0, 1, 1, 0, 0, 0);
  field.char(-200, 0, 1, 1, 0, 0, 0);
  for (let i = 0; i < 3999; i++) field.hole(1024 + i, 0, 1, 0, i, i);
  assert.equal(upload(), 0);
  field.follow(200, 0);
  assert.equal(field.burnt, false);
  field.follow(-200, 0);
  assert.equal(field.burnt, true);
  assert.ok(upload() > 0);
});

test('the torn sample reaches the last glass texel after wrapping, replay or overlap', () => {
  const { field } = ground();
  const u = new Float32Array(STRIKE_FLOATS);
  const contains = (at: number, x: number, z: number) =>
    u[at]! <= x && u[at + 1]! <= z && u[at + 2]! >= x && u[at + 3]! >= z;
  field.char(22, 0, 2, 0.8, 0.15, 1, 2);
  field.bounds(u);
  assert.ok(contains(STRIKE_AT.soil, 22, 0));
  assert.ok(!contains(STRIKE_AT.glass, 22, 0));
  field.melt(-0.01, 0, 0.8, 2, 44);
  field.hole(-0.01, 0, 1, 0, 4, 5);
  field.bounds(u);
  assert.ok(contains(STRIKE_AT.glass, -0.15, 0.15));
  assert.ok(!contains(STRIKE_AT.glass, 22, 0));
  const initial = u.slice();
  field.follow(-16, 16);
  field.follow(256, -256);
  field.bounds(u);
  assert.ok(!field.burnt && !contains(STRIKE_AT.glass, 0, 0));
  field.follow(0, 0);
  field.bounds(u);
  assert.deepEqual(u, initial);
  field.reset();
  field.melt(56, 0, 0.8, 5, 1);
  field.bounds(u);
  assert.ok(contains(STRIKE_AT.soil, 56.15, 0) && contains(STRIKE_AT.glass, 56.15, 0));
  field.reset();
  field.bounds(u);
  assert.ok(!contains(STRIKE_AT.soil, 56, 0) && !contains(STRIKE_AT.glass, 56, 0));
});
