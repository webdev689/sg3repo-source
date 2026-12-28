import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawBurst, SHELL } from './burst.ts';
import type { Brush, V } from './kit.ts';

test('late shell smoke travels with the front and reuses its thirteen lobes on a seek', () => {
  const capture = (wind: V) => {
    const haze: V[] = [];
    const brush = { wind, haze: (p: V) => haze.push(p) } as unknown as Brush;
    drawBurst(brush, () => 0, [0, 0, 0], SHELL, 1701, 1.8);
    return haze;
  };
  const east = capture([1, 0, 0]);
  const north = capture([0, -1, 0]);
  assert.equal(east.length, 13);
  assert.deepEqual(east, capture([1, 0, 0]));
  for (const [i, [x, y, z]] of east.entries()) {
    const [u, v, w] = north[i]!;
    assert.equal(y, v);
    assert.ok(x > u && Math.abs(x - u - (z - w)) < 1e-6);
  }
});
