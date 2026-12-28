import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footing } from './footing.ts';
import type { Operation } from './layout.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';

const footpath = [-50, 50].map((z) => ({ x: 40, z }));
/** Land of one shape, with the footpath along it. */
const land = (height: (x: number) => number) =>
  ({ height, bed: height, radius: 64, roads: [], trails: [footpath] }) as unknown as Operation;

test('a mountainside is shut, and a hill, a bank and a footpath are not', () => {
  const slope = (rise: number) => footing(land((x) => 100 + x * rise));
  assert.ok(slope(1)(0, 0));
  assert.ok(slope(-3)(0, 0), 'from above as well');
  assert.ok(!slope(0.8)(0, 0), 'a footpath climbs this much');
  assert.ok(!slope(3)(40, 10), 'the footpath');
  assert.ok(!footing(land((x) => (x > 0 ? 2.5 : 0)))(0, 0), 'a bank');
  assert.ok(footing(land((x) => (x > 0 ? 8 : 0)))(0, 0), 'a cliff');
  assert.ok(slope(1)(500, 0) && !slope(0.8)(500, 0), 'and past the edge of the land');
});

test('a region is judged once, and a square of it is the same whoever asks first', () => {
  const region = generateRegion(provinces[1], 7001),
    steep = footing(region),
    afresh = footing({ ...region });
  assert.equal(footing(region), steep);
  assert.notEqual(afresh, steep);
  let [first, second] = ['', ''];
  for (let k = 0; k < 40_000; k++) {
    const at = (n: number) => [(n % 200) * 9.7 - 970, Math.floor(n / 200) * 9.7 - 970] as const;
    first += Number(steep(...at(k)));
    second = Number(afresh(...at(39_999 - k))) + second;
  }
  assert.ok(first.includes('1') && first.includes('0'));
  assert.equal(second, first);
});

test('the mountains of a region shut none of its roads, footpaths or sites', () => {
  // Survey the original district as well as the switchback reference. The new watershed
  // has more traversable benches at 7001. Keep a separate deeply cut district under test.
  for (const seed of [7001, 7314]) {
    const region = generateRegion(provinces[1], seed),
      steep = footing(region);
    let shut = 0;
    for (let x = -900; x <= 900; x += 60) for (let z = -900; z <= 900; z += 60) shut += Number(steep(x, z));
    if (seed === 7001) assert.equal(shut, 155);
    else assert.ok(shut > 200, `${shut} of 961 points`);
    for (const at of [...region.roads.flatMap(({ line }) => line), ...region.trails.flat(), ...region.sites])
      assert.ok(!steep(at.x, at.z));
  }
});
