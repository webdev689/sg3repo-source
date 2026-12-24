import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { coarsen, eye } from './coarse.ts';

const names = { '.': 0, r: '#aa2211', d: '#110a08', W: eye.lit, w: eye.shaded, P: eye.pupil } as const;
/** A little-endian canvas pixel, as `getImageData` gives it. */
function pixel(name: string) {
  const hex = names[name as keyof typeof names];
  if (!hex) return 0;
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return ((255 << 24) | (blue! << 16) | (green! << 8) | red!) >>> 0;
}
function flat(...rows: string[]) {
  const pixels = Uint32Array.from([...rows.join('')].map(pixel));
  coarsen(pixels, rows[0]!.length);
  const back = new Map(Object.keys(names).map((name) => [pixel(name), name]));
  const drawn = [...pixels].map((rgba) => back.get(rgba)).join('');
  return rows.map((row, i) => drawn.slice(i * row.length, (i + 1) * row.length));
}

test('a portrait is drawn in blocks of two by two, each its commonest colour', () => {
  assert.deepEqual(flat('rrdd', 'rdrd'), ['rrdd', 'rrdd']);
  assert.deepEqual(flat('rd', 'dr'), ['dd', 'dd'], 'the darkest of those that tie, which keeps a mouth');
  assert.deepEqual(flat('..', 'rr'), ['..', '..'], 'half a block of a head leaves none sticking out');
});

test('an eye thinner than a block keeps its white, but not where the pupil is or twice over', () => {
  assert.deepEqual(flat('ddddddd.', 'dWWPPPWd'), ['WWddddWW', 'WWddddWW']);
  assert.deepEqual(flat('rw', 'dd'), ['dd', 'dd']);
});
