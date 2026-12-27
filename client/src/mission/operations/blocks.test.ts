import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../render/g.ts';
import { FLOATS } from '../render/geometry.ts';
import { around, meets, outside, trimmed, turned, within, type Block } from './blocks.ts';
import { capture } from './meshForTests.ts';
import { siteKit } from './siteKit.ts';

const room: Block = [-2, 0, -3, 2, 3, 3];
const volume = ([x0, y0, z0, x1, y1, z1]: Block) => (x1 - x0) * (y1 - y0) * (z1 - z0);
const area = (points: readonly Point[]) =>
  points.reduce(
    (sum, [x, y], i) => sum + x * points[(i + 1) % points.length]![1] - y * points[(i + 1) % points.length]![0],
    0,
  ) / 2;

test('the block round a turned box is the one that its drawn corners fill', () => {
  for (const [spin, pitch, roll] of [
    [0, 0, 0],
    [0.7, 0, 0],
    [0, 0.5, 0],
    [0, 0, -0.4],
    [-1.1, 0.3, 0.9],
    [2.6, -0.8, 0.2],
  ] as const) {
    const at: Point = [4, 5, -6],
      size: Point = [3, 1, 2];
    // A kit of this seed is not mirrored.
    const mesh = capture((g) => siteKit(g, 0, 0, 0, 0, 4).box(...at, ...size, 0x808080, spin, pitch, roll));
    const drawn = around(
      Array.from(
        { length: mesh.length / FLOATS },
        (_, i) => mesh.slice(i * FLOATS, i * FLOATS + 3) as unknown as Point,
      ),
    );
    for (const [k, v] of turned(at, size, spin, pitch, roll).entries()) assert.ok(Math.abs(v - drawn[k]!) < 1e-6);
  }
});

test('a room cut out of a piece leaves all that lies outside it and nothing within', () => {
  // A wall along its side, a chimney through its middle, a plinth all round it, a crate in it, and a shed beside it.
  const cases: [Block, number][] = [
    [[1.8, 0, -4, 2.2, 5, 4], 0.4 * 5 * 8 - 0.2 * 3 * 6],
    [[-0.5, -1, -0.5, 0.5, 9, 0.5], 7],
    [[-3, -0.5, -4, 3, 0.3, 4], 6 * 0.8 * 8 - 4 * 0.3 * 6],
    [[-1, 0.5, -1, 1, 1, 1], 0],
    [[3, 0, 0, 5, 2, 2], 8],
  ];
  for (const [piece, rest] of cases) {
    const left = outside(piece, room, [0, 2, 1], 0.001);
    assert.ok(!left.some((part) => meets(part, room)));
    assert.ok(Math.abs(left.reduce((sum, part) => sum + volume(part), 0) - rest) < 1e-9, String(piece));
  }
});

test('a slanting sheet keeps its slant and its size outside the room', () => {
  // A roof that comes in over one eave: 8 m wide on the plan, half of it over the room, its foot below the ceiling.
  const sheet: readonly Point[] = [
    [-4, 2, 0],
    [4, 2, 0],
    [4, 6, 1],
    [-4, 6, 1],
  ];
  const left = trimmed(sheet, room, [0, 2, 1]);
  assert.ok(Math.abs(left.reduce((sum, part) => sum + Math.abs(area(part)), 0) - (32 - 4)) < 1e-9);
  for (const [, y, z] of left.flat()) assert.ok(Math.abs(z - (y - 2) / 4) < 1e-9);
  assert.deepEqual(trimmed(sheet, [10, 0, 0, 11, 1, 1], [0, 2, 1]), [sheet]);
});

test('a bar is within a block just where it runs through it', () => {
  assert.deepEqual(within([-6, 1, 0], [6, 1, 0], 0, room), [4 / 12, 8 / 12]);
  assert.equal(within([-6, 4, 0], [6, 4, 0], 0.5, room), null);
  assert.equal(within([-6, 1, 0], [-3, 1, 0], 0.5, room), null);
});
