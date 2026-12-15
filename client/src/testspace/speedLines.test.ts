import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Flat, VERTEX_FLOATS } from './flat.ts';
import { drawSpeedLines, streaksOf } from './speedLines.ts';

const VIEW = { width: 480, height: 270 };
const FROM = { x: 240, y: 100 };
/** The lines drawn at `share` of the boost, `seconds` in, as [x, y] ends. */
const drawn = (share: number, seconds: number) => {
  const flat = new Flat();
  drawSpeedLines(flat, streaksOf(), VIEW, FROM, share, seconds, [200, 200, 200]);
  const values = flat.lines.take();
  return Array.from({ length: values.length / VERTEX_FLOATS }, (_unused, vertex) => [
    values[vertex * VERTEX_FLOATS] ?? Number.NaN,
    values[vertex * VERTEX_FLOATS + 1] ?? Number.NaN,
  ]);
};

test('no streaks without a boost, more the stronger it is, every one at its cap', () => {
  assert.equal(drawn(0, 1).length, 0);
  assert.equal(drawn(0.5, 1).length, 48);
  assert.equal(drawn(1, 1).length, 96);
});

test("at its cap a streak runs four tenths of the way to the view's corner", () => {
  const reach = Math.hypot(VIEW.width, VIEW.height) / 2;
  const [[fromX = 0, fromY = 0] = [], [toX = 0, toY = 0] = []] = drawn(1, 1);
  assert.ok(Math.abs(Math.hypot(toX - fromX, toY - fromY) - 0.4 * reach) < 1e-3);
});

test('the streaks rush out past the middle of the view, the same every run', () => {
  const reach = Math.hypot(VIEW.width, VIEW.height) / 2;
  for (const [x, y] of drawn(1, 2.5))
    assert.ok(Math.hypot((x ?? 0) - FROM.x, (y ?? 0) - FROM.y) >= 0.45 * reach - 1e-9);
  assert.deepEqual(drawn(1, 2.5), drawn(1, 2.5));
  assert.notDeepEqual(drawn(1, 2.5), drawn(1, 2.6));
});
