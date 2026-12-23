import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRANSFER } from '../../client/src/gpu/passage.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { landingSeed, orders, regionNames } from './landings.ts';
import { Transmat } from './transmat.ts';

test('Every world has orders and named regions, and no two regions share a land', () => {
  const names = regionNames(readFileSync('tools/stargrim/conquest-regions.tsv', 'utf8'));
  assert.deepEqual(Object.keys(names).sort(), provinces.map(({ id }) => id).sort());
  assert.deepEqual(Object.keys(orders).sort(), Object.keys(names).sort());
  const seeds = provinces.flatMap(({ id }, world) => names[id]!.map((_name, i) => landingSeed(world, i)));
  assert.equal(seeds.length, 32);
  assert.equal(new Set(seeds).size, 32);
});

test('The scan changes the view once behind full cover, and clears only once the soldier has arrived', () => {
  const trip = new Transmat();
  let changes = 0,
    now = 0;
  const run = (seconds: number, arrived: boolean) => {
    for (const until = now + seconds * 1000; now < until; now += 20) trip.frame(now, arrived);
  };
  trip.go(() => changes++);
  // The last mission is still on screen as the next one starts.
  run(1.4, true);
  assert.equal(changes, 0);
  run(0.4, false);
  assert.deepEqual([changes, trip.age, trip.covered], [1, TRANSFER.cover, true]);
  // The land may take its time. A press meanwhile starts nothing, and nothing is drawn again.
  trip.go(() => changes++);
  assert.equal(trip.frame(now, false), false);
  run(5, false);
  assert.equal(trip.age, TRANSFER.cover);
  run(1, true);
  assert.equal(trip.covered, false);
  assert.ok(trip.age > TRANSFER.cover);
  run(1.2, true);
  assert.deepEqual([changes, trip.age], [1, -1]);
});
