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
        assert.ok(!ground.steep(at.x, at.z), 'off the mountains');
      }
      for (const job of jobs) assert.ok(distance(job, landing) > 40);
    }
  }
});

test('a landing moves to where it is asked, and from a mountain to the nearest ground a squad can land on', () => {
  const ground = grounds[1]!,
    plan = planSortie(ground, 3, 800),
    { centre, radius, jobs, extras, exit } = plan;
  assert.deepEqual(landAt(plan, plan.landing).landing, plan.landing);
  let mountains = 0;
  for (let k = 0; k < 24; k++) {
    const [a, r] = [k * 0.7, radius * (0.2 + k * 0.03)],
      at = { x: centre.x + r * Math.sin(a), z: centre.z + r * Math.cos(a) },
      { landing } = landAt(plan, at);
    mountains += Number(ground.steep(at.x, at.z));
    assert.ok(ground.lands(landing, [...jobs, ...extras, exit]));
    assert.ok(plan.reach.far(landing.x, landing.z) >= 0);
  }
  assert.ok(mountains > 5, 'some were asked for on a mountain');
});
