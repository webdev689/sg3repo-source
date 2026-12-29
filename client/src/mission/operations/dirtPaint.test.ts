import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirtColumns, dirtLane, dirtRows, dirtVerge } from '../render/dirtLight.ts';
import { dirtProfile, paintDirt, type DirtKind } from './dirtPaint.ts';
import { provinces, type Province } from './provinces.ts';

const climate = (name: Province['climate']) => provinces.find((p) => p.climate === name)!;
function sheet(world: Province, kind: DirtKind) {
  const pixels = new Uint8ClampedArray(2 * dirtColumns * dirtRows * 4);
  paintDirt(world, kind, pixels);
  return pixels;
}
/** The mean of one channel down the whole of a column, over its solid pixels. */
function mean(pixels: Uint8ClampedArray, column: number, channel: number) {
  let [sum, count] = [0, 0];
  for (let y = 200; y < dirtRows - 200; y++) {
    const k = (column + y * 2 * dirtColumns) * 4;
    if (!pixels[k + 3]) continue;
    sum += pixels[k + channel]!;
    count++;
  }
  return sum / count;
}

test('a planet’s dirt is painted the same each time, and no two planets or kinds alike', () => {
  const twin = sheet(climate('rain'), 'Twin track');
  assert.deepEqual(twin, sheet(climate('rain'), 'Twin track'));
  assert.notDeepEqual(twin, sheet(climate('snow'), 'Twin track'));
  assert.notDeepEqual(twin, sheet(climate('rain'), 'Gravel'));
});

test('a dirt road is whole under the wheels and torn at its edges, and a clear pixel has no colour to bleed', () => {
  for (const kind of ['Gravel', 'Twin track'] as const) {
    const pixels = sheet(climate('dust'), kind);
    const rut = (dirtLane / 2) * dirtProfile(kind)[1];
    let [clear, torn] = [0, 0];
    for (let y = 0; y < dirtRows; y++)
      for (let x = 0; x < dirtColumns; x++) {
        const k = (x + y * 2 * dirtColumns) * 4,
          out = Math.abs(x - (dirtColumns - 1) / 2);
        if (pixels[k + 3]) {
          if (out > dirtLane / 2) torn++;
          continue;
        }
        clear++;
        assert.deepEqual([...pixels.subarray(k, k + 3)], [0, 0, 0]);
        assert.ok(Math.abs(out - rut) > 9, 'solid under the wheels');
        // Every road of a planet meets the junctions in the same whole stone.
        if (y < 36 || y >= dirtRows - 36) assert.ok(out >= dirtLane / 2, 'solid where roads meet');
      }
    const verges = 2 * dirtVerge * dirtRows;
    assert.ok(clear > verges * 0.4 && torn > verges * 0.05, `${kind}: ${clear} clear, ${torn} torn`);
  }
});

test('ruts are darker than the road beside them, and their two sides lean toward one another', () => {
  for (const world of [climate('rain'), climate('dust'), climate('ash')]) {
    const pixels = sheet(world, 'Twin track');
    for (const side of [-1, 1]) {
      const at = Math.round((dirtColumns - 1) / 2 + side * (dirtLane / 2) * dirtProfile('Twin track')[1]);
      assert.ok(mean(pixels, at, 1) < mean(pixels, at + side * 18, 1) - 8, world.climate);
      // Red is the slope across: down into the rut from the left of it, up again to the right.
      const [left, right] = [-6, 6].map((d) => mean(pixels, dirtColumns + at + d, 0));
      assert.ok(left! < 122 && right! > 134, `${world.climate}: ${left} and ${right}`);
    }
  }
});

test('water stands only where it rains', () => {
  const standing = (world: Province) => {
    const pixels = sheet(world, 'Gravel');
    let count = 0;
    for (let y = 0; y < dirtRows; y++)
      for (let x = dirtColumns; x < 2 * dirtColumns; x++)
        if (pixels[(x + y * 2 * dirtColumns) * 4 + 2] === 255) count++;
    return count;
  };
  assert.ok(standing(climate('rain')) > 2000);
  for (const dry of ['dust', 'ash', 'snow'] as const) assert.equal(standing(climate(dry)), 0);
});
