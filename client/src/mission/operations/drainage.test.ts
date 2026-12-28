import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drain } from './drainage.ts';

function runoff(count: number, height: (x: number, z: number) => number) {
  const heights = Float32Array.from({ length: count * count }, (_, i) => height(i % count, Math.floor(i / count)));
  const original = heights.slice(),
    area = new Float32Array(heights.length).fill(NaN);
  drain(heights, count, area);
  assert.deepEqual(heights, original);
  assert.ok(area.every(Number.isFinite));
  return (x: number, z: number) => area[x + z * count]!;
}

test('both slopes feed the valley, and a closed basin retains its entire catchment', () => {
  const valley = runoff(41, (x, z) => 14 + Math.abs(x - 20) - z / 4);
  assert.ok(valley(20, 32) > valley(20, 8) * 4);
  assert.ok(valley(20, 32) > valley(10, 32) * 10);
  assert.ok(Math.abs(valley(13, 22) - valley(27, 22)) < 0.001);
  const basin = runoff(33, (x, z) => 4 + (x - 16) ** 2 + (z - 16) ** 2);
  assert.ok(Math.abs(basin(16, 16) - 31 * 31) < 0.001);
});

test('flat pads have no preferred direction and no cell receives runoff through water or across a row boundary', () => {
  const flat = runoff(17, () => 5);
  for (let z = 1; z < 16; z++) for (let x = 1; x < 16; x++) assert.equal(flat(x, z), 1);
  const shore = runoff(17, (x) => (x < 5 ? 32 - x : x < 8 ? 0 : 2));
  assert.equal(shore(4, 8), 4);
  for (const x of [0, 5, 6, 7, 16]) assert.equal(shore(x, 8), 0);
  assert.equal(shore(8, 8), 1);
  assert.equal(shore(15, 8), 1);
});

test('equal drops split twice as much down a short edge as a longer diagonal', () => {
  const peak = runoff(7, (x, z) => (x === 3 && z === 3 ? 10 : 1));
  assert.ok(Math.abs(peak(3, 2) - 1 - 1 / 6) < 1e-6);
  assert.ok(Math.abs(peak(2, 2) - 1 - 1 / 12) < 1e-6);
});

test('a high outer rim contributes no water and cannot stall the catchment inside it', () => {
  const bowl = runoff(9, (x, z) => {
    if (x === 0 || z === 0 || x === 8 || z === 8) return 1000;
    return 1 + Math.abs(x - 4) + Math.abs(z - 4);
  });
  assert.ok(Math.abs(bowl(4, 4) - 49) < 1e-5);
  assert.equal(bowl(0, 0), 0);
});

test('a new cut catches water from its natural banks but leaves the unaffected watershed alone', () => {
  const count = 7,
    bed = new Float32Array(9 * 9).fill(20),
    catchment = new Uint8Array(bed.length).fill(2),
    soil = new Float32Array(bed.length),
    height = new Float32Array(count * count).fill(20),
    area = new Float32Array(height.length).fill(NaN);
  // The watershed is one cell larger in each direction. Its western bank carries nine units of runoff.
  catchment[4 * 9 + 3] = 6;
  const survey = { bed, catchment, soil, count: 9 };
  const centre = 3 * count + 3;
  height[centre] = 18;
  drain(height, count, area, survey);
  assert.equal(area[centre - 1], 9);
  assert.equal(area[centre], 9 + 7 + 1);
  assert.equal(area[centre + 2], 1);
  assert.equal(bed[4 * 9 + 4], 20);
  // Restoring the bed returns the historical catchment, with no new drainage.
  height[centre] = 20;
  drain(height, count, area, survey);
  assert.equal(area[centre], 1);
  assert.equal(area[centre - 1], 9);
});
