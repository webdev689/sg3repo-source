import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flagshipHull } from '../../gpu/capitalHulls.ts';
import { flagshipBuffer } from './flagship.ts';
import { VERTEX_BYTES, viewOf } from './frame.ts';
import { PICTURE, sitting } from './hullPictures.ts';

test('the native Keel pass sees the same steel, running lights and port side as the flight model', () => {
  for (let i = 0; i < 4; i++) {
    const { faces } = flagshipHull(i);
    const buffer = flagshipBuffer(i);
    assert.equal(buffer.byteLength, VERTEX_BYTES * faces.length * 3);
    const words = new DataView(buffer);
    for (const [
      index,
      {
        a: [x, y, z],
        color,
        lit,
      },
    ] of faces.entries()) {
      const start = index * 3 * VERTEX_BYTES;
      assert.equal(words.getFloat32(start, true), Math.fround(-x / 2));
      assert.equal(words.getFloat32(start + 4, true), Math.fround(y / 2));
      assert.equal(words.getFloat32(start + 8, true), Math.fround(-z / 2));
      assert.equal(words.getUint32(start + 16) >>> 8, Number.parseInt(color.slice(1), 16));
      assert.equal(words.getUint8(start + 19), lit ? 255 : 0);
    }
  }
});

test('the full mast and engine banks stay inside the orbit and field portraits at both limits of sway', () => {
  for (let i = 0; i < 4; i++) {
    const buffer = new Float32Array(flagshipBuffer(i));
    const sign = i % 2 ? 1 : -1;
    for (const above of [false, true])
      for (const sway of [-1, 1]) {
        const up = (above ? 0.37 : 0.115) + sway * 0.017;
        const range = above ? 133 : 70;
        const lens = sitting({ at: [0, range * Math.sin(up), -range * Math.cos(up)], heading: -sign * 1.19 });
        const m = viewOf(lens, PICTURE.width, PICTURE.height, 0);
        let reach = 0;
        for (let j = 0; j < buffer.length; j += VERTEX_BYTES / 4) {
          const dot = (k: number) =>
            (buffer[j]! - m[0]!) * m[k]! + (buffer[j + 1]! - m[1]!) * m[k + 1]! + (buffer[j + 2]! - m[2]!) * m[k + 2]!;
          reach = Math.max(reach, Math.abs((dot(4) * m[16]!) / dot(12)), Math.abs((dot(8) * m[17]!) / dot(12)));
        }
        assert.ok(reach < 0.98, 'Foundry ' + i + ' reaches ' + reach);
      }
  }
});
