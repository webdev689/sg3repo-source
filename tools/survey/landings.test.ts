import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRANSFER } from '../../client/src/gpu/passage.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { landingSeed, orders } from './landings.ts';
import { count, recruits, Squad } from './squad.ts';
import { Transmat } from './transmat.ts';

test('Every world has orders, and no two regions share a land', () => {
  assert.deepEqual(Object.keys(orders).sort(), provinces.map(({ id }) => id).sort());
  // The galaxy map's own table of regions (`tools/stargrim/conquest-regions.tsv`).
  const rows = readFileSync('tools/stargrim/conquest-regions.tsv', 'utf8').trim().split('\n').slice(1);
  const seeds = provinces.flatMap(({ id }, world) =>
    rows.filter((row) => row.split('\t')[2] === id).map((_row, i) => landingSeed(world, i)),
  );
  assert.equal(seeds.length, 32);
  assert.equal(new Set(seeds).size, 32);
});

test('Four different soldiers stand on the pads however they are changed, and none moves once the player is ready', () => {
  const squad = new Squad(recruits()),
    apart = () => {
      const held = squad.pads.filter((pad) => pad !== undefined);
      assert.equal(new Set(held).size, held.length);
    };
  assert.equal(new Set(squad.people.map(({ faction }) => faction)).size, 4);
  assert.equal(new Set(squad.people.map(({ call }) => call)).size, 8);
  for (let i = 0; i < 30; i++) {
    squad.turn(i % 4, i % 3 ? 1 : -1);
    apart();
  }
  squad.fill(0);
  assert.notEqual(squad.pads[0], undefined, 'the player stays');
  squad.fill(2);
  assert.equal(squad.pads[2], undefined);
  squad.fill(2);
  apart();
  const before = [...squad.pads];
  squad.ready(true);
  squad.turn(1, 1);
  squad.fill(3);
  assert.deepEqual(squad.pads, before);
});

test('The count from ready ends once, and stops where the player stands down', () => {
  const squad = new Squad(recruits());
  assert.equal(squad.step(10), false);
  squad.ready(true);
  assert.equal(squad.step(count - 0.1), false);
  squad.ready(false);
  assert.equal(squad.step(1), false);
  squad.ready(true);
  assert.equal(squad.step(count), true);
  assert.equal(squad.step(count), false);
});

test('The scan changes the view once full cover is on the screen, however far behind it is drawn', () => {
  const trip = new Transmat();
  let changes = 0,
    asked = -1;
  trip.go(() => changes++);
  // The last mission is still on screen as the next one starts, and the drawing thread answers nothing for 3 s.
  for (let now = 0; now < 3000; now += 20) if (trip.frame(now, true)) asked = trip.age;
  assert.deepEqual([changes, trip.age], [0, TRANSFER.cover]);
  assert.ok(asked < TRANSFER.cover, 'a second scan waits for the first');
  trip.drawn = asked;
  assert.equal(trip.frame(3000, true), true);
  assert.equal(changes, 0);
  trip.drawn = trip.age;
  trip.frame(3020, true);
  assert.equal(changes, 1);
});

test('The scan holds full cover for as long as the land takes, and one press is one trip', () => {
  const trip = new Transmat();
  let changes = 0,
    now = 0;
  const run = (seconds: number, arrived: boolean) => {
    for (const until = now + seconds * 1000; now < until; now += 20)
      if (trip.frame(now, arrived)) trip.drawn = trip.age;
  };
  trip.go(() => changes++);
  run(1.8, true);
  assert.equal(changes, 1);
  trip.go(() => changes++);
  run(5, false);
  assert.deepEqual([changes, trip.age, trip.covered], [1, TRANSFER.cover, true]);
  run(1, true);
  assert.equal(trip.covered, false);
  assert.ok(trip.age > TRANSFER.cover);
  run(1.4, true);
  assert.deepEqual([changes, trip.age], [1, -1]);
});
