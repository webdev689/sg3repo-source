import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance } from '../../client/src/mission/operations/land.ts';
import { defaults } from '../../client/src/mission/operations/geography.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { arrival, closing, Sortie, standIn, type Input } from './sortie.ts';
import { fly, slide } from './sortiePilot.ts';
import { Ground, landAt, planSortie } from './sortiePlan.ts';

const ground = (i: number) => new Ground(generateRegion(provinces[i]!, 7000 + i, defaults[provinces[i]!.id], 1024));
const first = ground(0);
const still: Input = {
  ahead: 0,
  right: 0,
  yaw: 0,
  pitch: 0,
  run: false,
  aim: false,
  fire: false,
  use: false,
  reload: false,
  patch: false,
};

test('a mission is played from the landing to the way out, which opens only when every job is done', () => {
  for (const [land, width] of [
    [first, 600],
    [ground(5), 800],
  ] as const) {
    const sortie = fly(planSortie(land, 3, width));
    assert.equal(sortie.outcome, 'out');
    assert.ok(sortie.tasks.every(({ doneAt }) => doneAt! < sortie.t - arrival - closing));
    assert.ok(sortie.kills >= 10, 'the nest at least');
    assert.ok(sortie.t > 120 && sortie.t < 1200, `${sortie.t} s`);
  }
});

test('the way out leaves on its own clock, without a soldier who is not in its circle', () => {
  const plan = planSortie(first, 3, 600),
    sortie = new Sortie({ ...plan, landing: plan.exit }, slide(plan.ground));
  const offer = () => sortie.use;
  assert.ok(!offer(), 'locked while a job is left');
  sortie.creatures = [];
  for (const task of sortie.tasks) task.state = 'done';
  sortie.exit.state = 'ready';
  assert.equal(offer()?.text, 'Activate the transmitter');
  offer()?.act();
  sortie.me.x += standIn.ring * 3;
  for (let t = 0; t < arrival + closing + 1 && !sortie.outcome; t += 1 / 20) {
    sortie.creatures = [];
    sortie.step(1 / 20, still);
  }
  assert.equal(sortie.outcome, 'left');
});

test('a soldier who goes down drops the cell there and is back at a safe place', () => {
  const plan = planSortie(first, 3, 600),
    cargo = plan.jobs.find(({ kind }) => kind === 'carry')!,
    sortie = new Sortie(landAt(plan, cargo), slide(plan.ground)),
    task = sortie.tasks.find(({ job }) => job === cargo)!;
  sortie.me.x = cargo.x;
  sortie.me.z = cargo.z;
  sortie.use!.act();
  assert.equal(sortie.carrying, task);
  // The cell's own guards finish it.
  for (let t = 0; t < 90 && !sortie.downs; t += 1 / 20) sortie.step(1 / 20, still);
  assert.equal(sortie.downs, 1);
  assert.ok(task.at !== 'hands' && distance(task.at, sortie.me) < 1);
  for (let t = 0; t < 4.2; t += 1 / 20) sortie.step(1 / 20, still);
  assert.ok(sortie.down <= 0 && sortie.me.hp > 60);
});

test('a soldier who runs at a mountain is stopped at its foot and told why', () => {
  const high = ground(1),
    plan = planSortie(high, 3, 800),
    { x, z } = plan.landing,
    foot = Array.from({ length: 72 }, (_, k) => (k * Math.PI) / 36).find((yaw) =>
      [20, 26, 32].every((d) => high.steep(x + d * Math.sin(yaw), z - d * Math.cos(yaw))),
    );
  assert.ok(foot !== undefined, 'a mountain stands by the landing');
  const sortie = new Sortie(plan, slide(high)),
    told = new Set<string>();
  for (let t = 0; t < 30; t += 1 / 20) {
    sortie.creatures = [];
    sortie.step(1 / 20, { ...still, ahead: 1, run: true, yaw: foot });
    told.add(sortie.notice.text);
    assert.ok(!high.steep(sortie.me.x, sortie.me.z));
  }
  assert.ok(told.has('Too steep to climb.'));
});
