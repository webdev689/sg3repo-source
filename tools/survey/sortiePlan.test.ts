import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults } from '../../client/src/mission/operations/geography.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { Ground, landAt, planSortie, spotsOf } from './sortiePlan.ts';

const grounds = provinces.map(({ id }, i) => new Ground(generateRegion(provinces[i]!, 7000 + i, defaults[id], 1024)));

test('every world holds a mission of each size, all of it within reach of the landing', () => {
  for (const ground of grounds) {
    const spots = spotsOf(ground);
    for (const width of [600, 800, 1200]) {
      const plan = planSortie(ground, 3, width, spots),
        { jobs, extras, exit, landing, centre, reach } = plan;
      assert.deepEqual(jobs.map(({ kind }) => kind).sort(), ['carry', 'machine', 'nest']);
      for (const at of [...jobs, ...extras, exit, landing, jobs.find(({ to }) => to)!.to!]) {
        assert.ok(distance(at, centre) < width / 2, 'inside the circle');
        assert.ok(reach.far(at.x, at.z) >= 0, 'on ground a soldier can reach');
      }
      for (const job of jobs) assert.ok(distance(job, landing) > 40);
    }
  }
});

test('a landing moves to where it is asked, or to the nearest ground a soldier can leave', () => {
  const plan = planSortie(grounds[0]!, 3, 800),
    moved = landAt(plan, plan.jobs[0]!);
  assert.ok(distance(moved.landing, plan.jobs[0]!) < 30);
  assert.equal(landAt(plan, { x: plan.centre.x + 5000, z: 0 }).landing, plan.landing);
});
