import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FIRST_HOLDERS, hasGround, PLANETS, planetOf, REGIONS } from './galaxy.ts';

const rows = (name: string) =>
  readFileSync(new URL(`../../tools/stargrim/conquest-${name}.tsv`, import.meta.url), 'utf8')
    .trimEnd()
    .split('\n')
    .slice(1)
    .map((line) => line.split('\t'));

test('the war is fought over the galaxy map’s own regions, from the hands they were in', () => {
  const names: Record<string, string> = {
    crimson: 'Crimson',
    jovian: 'Jovian',
    saturnian: 'Saturnian',
    dorset: 'Dorset',
  };
  const map = rows('regions').map((row) => [row[1], names[row[6]!] ?? (row[7] === 'true' ? 'Lattice' : null)]);
  assert.deepEqual(
    REGIONS.map((region) => [region, FIRST_HOLDERS.get(region)]),
    map,
  );
  const worlds = rows('board').filter((row) => row[1] === 'world');
  assert.deepEqual(
    [...PLANETS.values()].map(({ id, system, terrain }) => [id, system, terrain]),
    worlds.map((row) => [row[2], row[3], row[10]]),
  );
});

test('a border is one from either side, and the whole galaxy is joined by them', () => {
  for (const { id, borders } of PLANETS.values())
    for (const other of borders) assert.ok(PLANETS.get(other)?.borders.includes(id), `${id} and ${other}`);
  const reached = new Set(['tern']);
  for (const id of reached) for (const other of PLANETS.get(id)!.borders) reached.add(other);
  assert.equal(reached.size, PLANETS.size);
});

test('no one lands on a gas giant, on Raum or on a place the map has not got', () => {
  assert.ok(hasGround('tern/cold-harbor'));
  for (const region of ['aurum/gilded-deep', 'raum/sol-court', 'tern/nowhere', 'nowhere', ''])
    assert.equal(hasGround(region), false, region);
  assert.equal(planetOf('nowhere/at-all'), undefined);
  assert.equal(REGIONS.filter(hasGround).length, 164);
});
