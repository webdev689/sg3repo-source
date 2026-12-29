import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { After } from '../../../../shared/war/aftermath.ts';
import { missionFrom } from '../../rules/mission.ts';
import { diverted } from './afterRoad.ts';
import { landing } from './landings.ts';
import { generateRegion } from './regions.ts';
import { sortieGround } from './sortieGround.ts';
import { assign, guardedCamp } from './sortieOrders.ts';
import { dropAt, firstDrop, OpenGround, planSortie } from './sortiePlan.ts';

const { province, seed, shape } = landing('juniper/sower-fen')!;
const survey = planSortie(generateRegion(province, seed, shape), seed, 1);
const choices = [
  'machine nest carry',
  'nest nest machine',
  'station carry machine',
  'carry station machine',
  'station station station',
  'nest nest station',
  'station station machine',
  'station station station',
];

test('the daily rotation uses the existing posts. Recovered intelligence overrides it with the hunt', () => {
  assert.equal(survey.order, undefined);
  for (const [order, jobs] of choices.entries()) {
    const plan = assign(survey, 96 + order);
    assert.equal(plan.order ?? 0, order);
    assert.equal(plan.jobs.map((job) => job.task).join(' '), jobs);
    for (const job of plan.jobs) assert.equal(plan.ground.room[plan.ground.near(job)], 2);
    if (order === 5) {
      assert.ok(plan.bunker);
      assert.equal(plan.jobs[1]!.task === 'nest' && plan.jobs[1]!.camp, plan.bunker.camp);
    }
  }
  const field = { ...survey.field, after: After.intel };
  assert.equal(assign({ ...survey, field }, 98).order, 7);
  assert.equal(assign(survey, 98, 4).order, 4);
});

test('a sparse island can still guard its first weapon and fall back to a sweep', () => {
  const first = survey.camps[0]!;
  assert.equal(guardedCamp([first]), first);
  const sparse = { ...survey, camps: [first] };
  assert.equal(assign(sparse, 97).order, undefined);
  assert.equal(assign(sparse, 101).order, 5);
  const field = { ...survey.field, after: After.power };
  const second = survey.camps.slice(1).find((camp) => camp.size === 'light')!;
  const both = assign({ ...survey, field, camps: [first, second] }, 97);
  assert.equal(both.order, 1);
  assert.equal(both.jobs[1]!.task, 'nest');
  assert.equal(both.camps[1], second);
});

test('a requested landing moves clear of new machines and nests, including on a second colony', () => {
  const plan = assign(survey, 97);
  assert.equal(plan.order, 1);
  for (const job of plan.jobs) {
    const at = job.task === 'nest' ? plan.camps[job.camp]!.nests[0]! : job;
    const drop = dropAt(plan, at);
    assert.equal(drop.why, 'No room to land');
    assert.ok(drop.moved > 4);
    assert.equal(dropAt(plan, drop).why, undefined);
  }
  const garrison = assign(survey, 100);
  assert.equal(dropAt(garrison, garrison.jobs[2]!).moved, 0, 'a radio alone does not block the pad');
});

test('a crossing repair occupies one lane on the ground and never the bed under a raised deck', () => {
  const centre = { x: 0, z: 0 };
  const line = [-8, -4, 0, 4, 8].map((z) => ({ x: 0, y: 1, z, bridge: false }));
  const region = {
    ...survey.region,
    roads: [{ ...survey.region.roads[0]!, line }],
    trails: [],
    height: () => 1,
    bed: () => 1,
  };
  const deck = { ...centre, kind: 'deck' as const, id: 'ramp', y: 5, w: 24, h: 1, d: 24, yaw: 0, paint: 0 };
  function repair(elevated: boolean, after: number) {
    const ground = new OpenGround(region, centre, elevated ? [deck] : [], 32);
    ground.flood(ground.near(centre), 1, 2);
    const field = { ...survey.field, after };
    return diverted({ ...survey, region, ground, centre, field }, () => true);
  }
  const barriers = repair(false, After.crossing);
  assert.equal(barriers.length, 4);
  assert.ok(barriers.every((panel) => panel.x < 0 && panel.x > -4 && Math.abs(panel.z) < 0.001));
  assert.deepEqual(repair(false, 0), []);
  assert.deepEqual(repair(true, After.crossing), []);
});

test('the room accepts each staged primary, gates the third step and supplies live marks', () => {
  const module = new WebAssembly.Module(
    readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
  );
  for (const order of [1, 2, 3, 4, 6, 7]) {
    const plan = assign(survey, 96 + order);
    const drop = order === 1 ? dropAt(plan, plan.jobs[2]!) : firstDrop(plan);
    const { land, orders } = sortieGround(plan, 96 + order, drop);
    const mission = missionFrom(module);
    mission.make(
      { version: 3, alias: 'Quill', save: 'pad', starter: 'Dorset' },
      { assist: false, story: false, steady: false },
      1847,
    );
    mission.deploy(land, orders);
    mission.tick();
    mission.tick();
    const { sortie, front } = mission.state()!;
    assert.ok(sortie);
    assert.equal(sortie.order, order);
    assert.equal(sortie.jobs.map((job) => job.task).join(' '), choices[order]);
    assert.deepEqual(
      sortie.jobs.map((job) => !!job.locked),
      [false, false, true],
    );
    if (order === 2 || order === 6) {
      const origin = front?.sites.find((site) => site.kind === (order === 2 ? 'recover' : 'rescue'));
      assert.ok(origin);
      assert.deepEqual(sortie.jobs[0]!.mark, { x: origin.x, z: origin.z });
    }
  }
});
