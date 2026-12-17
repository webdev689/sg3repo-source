import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draw } from './pen.ts';
import type { Pen } from './pen.ts';

/** The strokes on a pen that keeps each rectangle filled. */
function strokes() {
  const filled: number[][] = [];
  const pen = { fillStyle: '', fillRect: (...rect: number[]) => filled.push(rect) } as unknown as Pen;
  return { filled, tools: draw(pen) };
}

test('a polygon fills whole pixel rows between its edges, crossed at pixel centres', () => {
  const { filled, tools } = strokes();
  tools[2]('#000', 0, 0, 4, 0, 0, 4);
  assert.deepEqual(filled, [
    [0, 0, 4, 1],
    [0, 1, 3, 1],
    [0, 2, 2, 1],
    [0, 3, 1, 1],
  ]);
  filled.length = 0;
  tools[2]('#000', 2, 1, 6, 3, 2, 5, -2, 3);
  assert.deepEqual(filled, [
    [1, 1, 2, 1],
    [-1, 2, 6, 1],
    [-1, 3, 6, 1],
    [1, 4, 2, 1],
  ]);
});

test('a line steps one pixel at a time along its longer axis', () => {
  const { filled, tools } = strokes();
  tools[1]('#000', 0, 0, 3, 1);
  tools[0]('#000', 2, 3);
  assert.deepEqual(filled, [
    [0, 0, 1, 1],
    [1, 0, 1, 1],
    [2, 1, 1, 1],
    [3, 1, 1, 1],
    [2, 3, 1, 1],
  ]);
});
