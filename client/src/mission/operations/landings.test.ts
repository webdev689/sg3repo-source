import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { landing } from './landings.ts';
import { cast, firsts, provinces } from './provinces.ts';

/** The galaxy map's own list of places. */
const places = readFileSync('tools/stargrim/conquest-regions.tsv', 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => row.split('\t')[1]!);
const gas = ['aurum', 'ferro', 'oxbow', 'umbra'];

test('every place on the galaxy map is ground of its own, but for the gas giants', () => {
  const seeds = new Set<number>(),
    forms = new Map<string, Set<string>>();
  for (const at of places) {
    const [planet] = at.split('/') as [string],
      land = landing(at);
    if (gas.includes(planet)) {
      assert.equal(land, undefined, at);
      continue;
    }
    assert.equal(land!.province.id, planet);
    assert.ok(land!.seed >= 0 && land!.seed < 2 ** 31, at);
    assert.deepEqual(landing(at), land);
    seeds.add(land!.seed);
    forms.set(planet, (forms.get(planet) ?? new Set()).add(land!.shape));
  }
  assert.equal(seeds.size, 164);
  assert.deepEqual([...forms.keys()].sort(), provinces.map(({ id }) => id).sort());
  for (const [planet, shapes] of forms) assert.ok(shapes.size > 1, `${planet} is one landform all over`);
});

test('no two planets look alike, and what a terrain shares takes the colours of each', () => {
  const far = (a: number, b: number) =>
    [16, 8, 0].reduce((sum, n) => sum + Math.abs(((a >> n) & 255) - ((b >> n) & 255)), 0);
  for (const [i, planet] of provinces.entries())
    for (const other of provinces.slice(i + 1).filter(({ terrain }) => terrain === planet.terrain)) {
      const apart = planet.land.reduce((sum, colour, part) => sum + far(colour, other.land[part]!), 0);
      assert.ok(apart > 100, `${planet.id} and ${other.id}: ${apart}`);
      assert.notEqual(planet.haze, other.haze);
    }
  assert.equal(firsts.length, new Set(provinces.map(({ terrain }) => terrain)).size);
  for (const planet of firsts) assert.equal(cast(planet, 0x68594a), 0x68594a);
  const farwatch = provinces.find(({ id }) => id === 'farwatch')!;
  assert.ok((cast(farwatch, 0x7d8486) & 255) > 0x86, 'its ice is bluer than Tern’s');
});
