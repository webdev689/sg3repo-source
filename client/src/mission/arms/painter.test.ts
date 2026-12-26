import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldRail } from './hud.ts';
import { C, painter, type Painter } from './painter.ts';

// Signal's A, and a bar for B.
const signal = { glyphs: { A: { rows: [14, 17, 17, 31, 17, 17, 17] }, B: { rows: [31, 0, 0, 0, 0, 0, 0] } } };

function painted(draw: (p: Painter) => void) {
  const rects: [number, number, number, number, string][] = [];
  draw(painter({ rect: (x, y, w, h, c) => rects.push([x, y, w, h, c]), icon: () => {} }, signal));
  return rects;
}

test('a glyph paints runs of its set bits, the leftmost first, and rows alike as one', () => {
  assert.deepEqual(
    painted((p) => p.text('A', 10, 20, '#fff')),
    [
      [11, 20, 3, 1, '#fff'],
      [10, 21, 1, 2, '#fff'],
      [14, 21, 1, 2, '#fff'],
      [10, 23, 5, 1, '#fff'],
      [10, 24, 1, 3, '#fff'],
      [14, 24, 1, 3, '#fff'],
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

/** The colors each pixel is painted with, in their order, so a see-through one counts as often as it is laid. */
function pixels(draw: (p: Painter) => void) {
  const laid = new Map<string, string>();
  for (const [x, y, w, h, c] of painted(draw))
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) laid.set(`${i},${j}`, (laid.get(`${i},${j}`) ?? '') + c);
  return [...laid].sort();
}

test('a plate lays every pixel as one built row by row would, and its middle takes no more boxes the taller it is', () => {
  const plate = (w: number, h: number, m: number) => (p: Painter) => p.bevel(3, 5, w, h, m, '#111', '#222c');
  for (const w of [7, 16, 40])
    for (let h = 1; h < 24; h++)
      for (let m = 0; m < 7; m++)
        assert.deepEqual(
          pixels(plate(w, h, m)),
          pixels(({ box, dot }) => {
            for (let i = 0; i < h; i++) {
              const d = Math.max(0, m - Math.min(i, h - 1 - i));
              box(3 + d, 5 + i, w - 2 * d, 1, i === 0 || i === h - 1 ? '#111' : '#222c');
              if (i === 0 || i === h - 1) continue;
              dot(3 + d, 5 + i, '#111');
              dot(3 + w - d - 1, 5 + i, '#111');
            }
          }),
          `${w} by ${h}, cut by ${m}`,
        );
  assert.equal(painted(plate(40, 47, 6)).length, painted(plate(40, 20, 6)).length);
});

test('a mark lays every pixel as one built cell by cell would, with a box for each run and for the rows alike', () => {
  const rows = ['.##.#', '.##.#', '.....', '##.##', '#####', '#####', '#...#'];
  for (const k of [1, 2, 3])
    assert.deepEqual(
      pixels((p) => p.mask(2, 4, rows, '#fffc', k)),
      pixels(({ box }) =>
        rows.forEach((row, j) =>
          [...row].forEach((cell, i) => cell === '#' && box(2 + i * k, 4 + j * k, k, k, '#fffc')),
        ),
      ),
    );
  assert.equal(painted((p) => p.mask(2, 4, rows, '#fffc')).length, 7);
});

test('a rail lays every pixel as one built row by row would, with a box for the rows alike', () => {
  const rail = (h: number, full: number, lag: number) => (p: Painter) =>
    fieldRail(p, 8, 3, 99, h, full, '#c00', '#f88', '#600', lag);
  for (const h of [5, 7, 8, 9])
    for (const [full, lag] of [
      [0, 0],
      [0.02, 0],
      [0.4, 0.7],
      [1, 0],
    ] as const)
      assert.deepEqual(
        pixels(rail(h, full, lag)),
        pixels(({ box, dot }) => {
          const filled = Math.round(full * 99);
          box(7, 2, 103, h + 2, C.ink);
          for (let row = 0; row < h; row++) {
            const left = 8 + Math.floor((h - row - 1) / 4);
            box(left, 3 + row, 99, 1, '#2b3443');
            if (lag > full) box(left, 3 + row, Math.round(lag * 99), 1, C.gold);
            box(left, 3 + row, filled, 1, row === 0 ? '#f88' : row >= h - 2 ? '#600' : '#c00');
            if (row === 1 && filled > 0) dot(left + filled - 1, 3 + row, C.ice);
            for (let j = 1; j < 10; j++) dot(left + Math.round((99 * j) / 10), 3 + row, C.ink);
          }
        }),
      );
  assert.equal(painted(rail(9, 0.4, 0.7)).length, painted(rail(7, 0.4, 0.7)).length);
});
