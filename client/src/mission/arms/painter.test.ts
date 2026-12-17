import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C, painter } from './painter.ts';

// Signal's A, and a bar for B.
const signal = { glyphs: { A: { rows: [14, 17, 17, 31, 17, 17, 17] }, B: { rows: [31, 0, 0, 0, 0, 0, 0] } } };

function painted(draw: (p: ReturnType<typeof painter>) => void) {
  const rects: [number, number, number, number, string][] = [];
  draw(painter({ rect: (x, y, w, h, c) => rects.push([x, y, w, h, c]), icon: () => {} }, signal));
  return rects;
}

test('a glyph paints each row as runs of its set bits, the leftmost bit first', () => {
  assert.deepEqual(
    painted((p) => p.text('A', 10, 20, '#fff')),
    [
      [11, 20, 3, 1, '#fff'],
      [10, 21, 1, 1, '#fff'],
      [14, 21, 1, 1, '#fff'],
      [10, 22, 1, 1, '#fff'],
      [14, 22, 1, 1, '#fff'],
      [10, 23, 5, 1, '#fff'],
      [10, 24, 1, 1, '#fff'],
      [14, 24, 1, 1, '#fff'],
      [10, 25, 1, 1, '#fff'],
      [14, 25, 1, 1, '#fff'],
      [10, 26, 1, 1, '#fff'],
      [14, 26, 1, 1, '#fff'],
    ],
  );
});

test('letters advance by five and the tracking, a missing one leaves its space, and lower case reads as upper', () => {
  assert.deepEqual(
    painted((p) => p.text('b?b', 0, 0, '#fff', 1, 0, false, 2)),
    [
      [0, 0, 5, 1, '#fff'],
      [14, 0, 5, 1, '#fff'],
    ],
  );
});

test('scale multiplies every run, and right alignment ends the text at x', () => {
  // Two letters at scale 2 are (2 * 6 - 1) * 2 = 22 wide.
  assert.deepEqual(
    painted((p) => p.text('BB', 100, 0, '#fff', 2, 1)),
    [
      [78, 0, 10, 2, '#fff'],
      [90, 0, 10, 2, '#fff'],
    ],
  );
});

test('a shadow paints the text in ink one pixel down and right, first', () => {
  assert.deepEqual(
    painted((p) => p.text('B', 5, 5, '#fff', 1, 0, true)),
    [
      [6, 6, 5, 1, C.ink],
      [5, 5, 5, 1, '#fff'],
    ],
  );
});

test('a box rounds to whole pixels and an empty one paints nothing', () => {
  assert.deepEqual(
    painted((p) => {
      p.box(1.4, 2.6, 3.5, 1, '#000');
      p.box(0, 0, 0, 4, '#000');
    }),
    [[1, 3, 4, 1, '#000']],
  );
});
