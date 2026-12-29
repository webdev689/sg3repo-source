import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { bladeAtlas } from './bladeAtlas.ts';

const indices = Uint32Array.from({ length: 256 }, (_, i) => i);
const frame = new Uint32Array(192 * 108);

test('the bevel stays on steel through empty space, light, fingers and the dark seam, and stops before a cut', () => {
  const row = [0, 16, 22, 23, 28, 33, 41, 47, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36];
  const drawing = Buffer.concat([
    Buffer.alloc(80 * 4),
    Buffer.from([126, 0, row.length, 0, ...row]),
    Buffer.alloc(27 * 4),
  ]);
  const parts = Array<Buffer>(4).fill(drawing);
  const table = {
    first: { lean: [[], []], guard: [0] },
    third: { hipPaint: {} },
    cells: 0,
    starts: parts.map((_, i) => i * drawing.length),
    soldierStart: 4 * drawing.length,
  };
  const head = Buffer.from(JSON.stringify(table));
  const len = Buffer.alloc(4);
  len.writeUint32LE(head.length);
  const raw = new Uint8Array(Buffer.concat([len, head, ...parts, Buffer.alloc(2 + 4 * 128 * 56)]));
  const copy = raw.slice();
  const atlas = bladeAtlas(raw.buffer);
  for (const hand of [2, 6]) {
    const draw = (key: number) => {
      atlas.front(frame, key, hand, indices);
      const start = 80 * 192 + 126;
      return Array.from(frame.slice(start, start + row.length));
    };
    const lit = draw(0);
    assert.deepEqual(lit.slice(0, 8), row.slice(0, 8));
    assert.deepEqual(lit.slice(11, 15), [37, 37, 37, 37]);
    assert.deepEqual(draw(1), row);
    assert.deepEqual(draw(0), lit);
  }
  assert.deepEqual(raw, copy);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('both complete blade sheets retain all their original pixels outside the four guard bevels', () => {
    const raw = Uint8Array.from(inflateSync(readFileSync(join(stage, ART['mission/arms/blade'][0]))));
    const view = new DataView(raw.buffer);
    const from = 4 + view.getUint32(0, true);
    const table = JSON.parse(new TextDecoder().decode(raw.subarray(4, from))) as {
      first: { guard: number[]; lean: unknown[] };
      starts: number[];
    };
    const atlas = bladeAtlas(raw.buffer);
    const count = table.first.lean.length;
    const original = new Uint32Array(frame.length);
    for (const [id, start] of table.starts.entries()) {
      let at = from + start;
      original.fill(0);
      for (let y = 0; y < 108; y++) {
        const x = view.getUint16(at, true);
        const n = view.getUint16(at + 2, true);
        at += 4;
        original.set(raw.subarray(at, at + n), y * 192 + x);
        at += n;
      }
      const key = id % count;
      atlas.front(frame, key, id >= count ? 6 : 2, indices);
      if (!table.first.guard.includes(key)) {
        assert.deepEqual(frame, original);
        continue;
      }
      let changed = 0;
      for (const [i, pixel] of original.entries()) {
        if (frame[i] === pixel) continue;
        assert.ok(pixel >= 31 && pixel <= 42 && pixel !== 33 && pixel !== 41);
        assert.ok([31, 34, 35, 36, 37, 39, 40, 42, 56].includes(frame[i]!));
        changed++;
      }
      assert.ok(changed > 0 && changed < 100);
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
