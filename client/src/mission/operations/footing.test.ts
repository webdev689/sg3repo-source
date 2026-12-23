import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footing } from './footing.ts';
import type { Operation } from './layout.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';

/** Land of one shape, with a footpath along z at x = 40. */
const land = (height: (x: number) => number) =>
  ({ height, roads: [], trails: [[{ x: 40, z: -50 }, { x: 40, z: 50 }]] }) as unknown as Operation; // prettier-ignore

test('a mountainside is shut, and a hill, a bank and a footpath are not', () => {
  const slope = (rise: number) => footing(land((x) => 100 + x * rise));
  assert.ok(slope(1)(0, 0));
  assert.ok(slope(-3)(0, 0), 'from above as well');
  assert.ok(!slope(0.8)(0, 0), 'a footpath climbs this much');
  assert.ok(!slope(3)(40, 10), 'the footpath');
  assert.ok(!footing(land((x) => (x > 0 ? 2.5 : 0)))(0, 0), 'a bank');
  assert.ok(footing(land((x) => (x > 0 ? 8 : 0)))(0, 0), 'a cliff');
});

test('the mountains of a region shut none of its roads, footpaths or sites', () => {
  const region = generateRegion(provinces[1], 7001),
    steep = footing(region);
  let shut = 0;
  for (let x = -900; x <= 900; x += 60) for (let z = -900; z <= 900; z += 60) shut += Number(steep(x, z));
  assert.ok(shut > 200, `${shut} of 961 points`);
  for (const at of [...region.roads.flatMap(({ line }) => line), ...region.trails.flat(), ...region.sites])
    assert.ok(!steep(at.x, at.z));
});
