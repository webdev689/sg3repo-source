import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gridOf, step } from './land.ts';
import { landing } from './landings.ts';
import { generateRegion } from './surveyRegion.ts';
import { watershed } from './watershed.ts';

test('a valley collects runoff from both slopes, preserves the shore and cuts deeper in wet country', () => {
  const bed = (x: number, z: number) => 12 + Math.abs(x) * 0.4 - z * 0.25;
  const wet = watershed(bed, 96, 'spore'),
    dry = watershed(bed, 96, 'cinder');
  // A narrow crest divides two slopes, a valley brings their runoff together.
  const ridge = watershed((x, z) => 12 - Math.abs(x) * 0.4 - z * 0.25, 96, 'spore');
  assert.ok(wet(0, 0) < dry(0, 0) && dry(0, 0) < bed(0, 0));
  assert.ok(wet(0, 0) < ridge(0, 0));
  const { count, bed: surface, soil, catchment } = wet.survey,
    centre = (count * count - 1) / 2;
  assert.ok(catchment[centre]! > catchment[centre + 12]!);
  for (let z = -96; z <= 96; z += step) {
    for (let x = 0; x <= 96; x += step) {
      assert.ok(Math.abs(wet(x, z) - wet(-x, z)) < 0.0001);
      const habitat = wet.habitat(x, z),
        k = centre + x / step + (z / step) * count;
      assert.equal(wet(x, z), surface[k]);
      assert.equal(habitat, soil[k]);
      assert.equal(catchment[k]! > 0, bed(x, z) > 0);
      assert.ok(habitat >= 0 && habitat <= 1);
      if (bed(x, z) <= 0) assert.equal(habitat, 0);
      if (bed(x, z) <= 0) assert.equal(wet(x, z), Math.fround(bed(x, z)));
      else assert.ok(wet(x, z) > 0);
    }
  }
  assert.equal(wet(180, 12), bed(180, 12));
  const rock = watershed((x, z) => (x === 0 && z === 0 ? 8 : -15), 24, 'storm');
  assert.ok(rock(0, 0) > 0 && rock(step, 0) === -15);
  const still = watershed(() => 25, 96, 'storm');
  for (let x = -168; x <= 168; x++) assert.equal(still(x, 0), 25);
});

test('shallow pools overflow into the valley and deep enclosed craters retain water', () => {
  const valley = (depth: number) =>
    watershed((x, z) => 15 + Math.abs(x) * 0.5 - z * 0.1 - (x === 0 && z === 0 ? depth : 0), 96, 'spore');
  const through = valley(0),
    pool = valley(0.8),
    crater = valley(5);
  assert.ok(Math.abs(through(0, 12) - pool(0, 12)) < 0.25, 'the little pool feeds the same gully');
  assert.ok(pool(0, 12) + 1 < crater(0, 12), 'a closed basin starves the gully below');
  assert.ok(pool.habitat(0, 12) > pool.habitat(44, 12), 'the valley bottom stays damp');
});

test('a steep slope delivers sediment to its foot, leaving the far side of the plain intact', () => {
  const flank = (_x: number, z: number) => 10 + Math.max(0, -z) * 0.7;
  const wet = watershed(flank, 96, 'spore', { rain: 1.22, erosion: 1.05 }),
    dry = watershed(flank, 96, 'spore', { rain: 0.65, erosion: 0.8 });
  assert.ok(wet(0, -20) < dry(0, -20) && dry(0, -20) < flank(0, -20));
  assert.ok(wet(0, 4) > flank(0, 4));
  assert.equal(wet(0, 48), flank(0, 48));
  assert.ok(wet.habitat(0, 0) > wet.habitat(0, 48));
  assert.ok(wet.habitat(0, -28) > dry.habitat(0, -28));
});

test('Chain Ridge keeps summits above its foothills without a box of cliffs or overflows in the rules', () => {
  const { province, seed, shape } = landing('tern/chain-ridge')!;
  const region = generateRegion(province, seed, shape);
  const { extent, count } = gridOf(region);
  const { heights, raw } = region;
  let edge = 0,
    low = 0,
    slopes = 0,
    cuts = 0;
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const x = i * step - extent,
        z = j * step - extent,
        k = j * count + i;
      const y = heights[k]!;
      assert.ok(Number.isFinite(y) && y > 0 && Math.round(y * 100) <= 32767);
      if (Math.max(Math.abs(x), Math.abs(z)) > extent - 96) {
        edge++;
        if (raw(x, z) < 150) low++;
      }
      if (Math.abs(y - raw(x, z)) > 50) cuts++;
      if (
        i &&
        j &&
        i < count - 1 &&
        j < count - 1 &&
        Math.hypot(heights[k + 1]! - heights[k - 1]!, heights[k + count]! - heights[k - count]!) > 2 * step * 0.85
      )
        slopes++;
    }
  assert.ok(region.high > 260, 'the high range remains');
  assert.ok(low > edge * 0.25, 'foothills extend past the survey');
  assert.ok(slopes < heights.length * 0.5, 'room to traverse the lower flanks');
  assert.equal(cuts, 0, 'no cut or embankment on Chain Ridge is deeper than 50 metres');
});
