import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewOf } from './canvasView.ts';

const box = (inlineSize: number, blockSize: number) => [{ inlineSize, blockSize }];

test("where the browser gives the device's own pixels, they are the size, and the ratio is theirs to the CSS size", () => {
  const view = viewOf({ contentBoxSize: box(333.5, 200), devicePixelContentBoxSize: box(667, 400) }, 2);
  assert.deepEqual(view, { width: 667, height: 400, ratio: 667 / 333.5 });
});

test('elsewhere the size is the CSS size times the ratio, rounded to whole pixels', () => {
  assert.deepEqual(viewOf({ contentBoxSize: box(333, 101) }, 1.5), { width: 500, height: 152, ratio: 1.5 });
});

test('a broken ratio counts as one, and a hidden canvas is sized nothing, at the screen ratio', () => {
  assert.deepEqual(viewOf({ contentBoxSize: box(10, 20) }, Number.NaN), { width: 10, height: 20, ratio: 1 });
  assert.deepEqual(viewOf({ contentBoxSize: box(10, 20) }, 0), { width: 10, height: 20, ratio: 1 });
  const hidden = { contentBoxSize: box(0, 0), devicePixelContentBoxSize: box(0, 0) };
  assert.deepEqual(viewOf(hidden, 2), { width: 0, height: 0, ratio: 2 });
});
