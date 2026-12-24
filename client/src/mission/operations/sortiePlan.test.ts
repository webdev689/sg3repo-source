import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom } from '../../rules/mission.ts';
import { chartPixels } from './groundChart.ts';
import { distance } from './land.ts';
import { landing } from './landings.ts';
import { generateRegion } from './regions.ts';
import { sortieGround } from './sortieGround.ts';
import { difficulties } from '../../platform/difficulty.ts';
import { campRadius, dropAt, edge, firstDrop, planSortie, sizes, type SortiePlan } from './sortiePlan.ts';
import { length, Ways } from './ways.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const FILE = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' };
const planned = (at: string, level: number) => {
  const { province, seed, shape } = landing(at)!;
  return { seed, shape, plan: planSortie(generateRegion(province, seed, shape), seed, level) };
};
/** A place of the galaxy map in each of four unlike landforms, each at another difficulty. */
const PLACES = [
  ['juniper/sower-fen', 'Timberline', 0],
  ['rusk/cinder-cone', 'Rift canyon', 1],
  ['nacre/breakwater', 'Archipelago', 3],
  ['thorn/needle-field', 'Fallen city', 4],
] as const;
const made = PLACES.map(([at, , level]) => ({ at, level, ...planned(at, level) }));

/** What the rules hold of a mission's first tick. */
function landed(plan: SortiePlan, seed: number, drop = firstDrop(plan)) {
  const { land, orders } = sortieGround(plan, seed, drop),
    mission = missionFrom(MODULE);
  mission.make(FILE, { assist: false, story: false, steady: false }, 1847);
  mission.deploy(land, orders);
  mission.tick();
  return mission.state()!;
}

test('the rules take the mission of each kind of land, and the soldier stands where the map said', () => {
  for (const [i, { at, plan, seed, shape, level }] of made.entries()) {
    assert.equal(shape, PLACES[i]![1], at);
    const drop = firstDrop(plan),
      run = landed(plan, seed, drop);
    assert.equal(run.step, 'operation', at);
    assert.ok(distance(run.p, drop) < 0.1, `${at}: moved`);
    assert.ok(Math.abs(run.p.motion!.height - plan.region.height(run.p.x, run.p.z)) < 0.1, `${at}: off the ground`);
    const { jobs, camps, caches, level: told } = run.sortie!;
    assert.equal(told, level);
    assert.deepEqual(
      jobs.map(({ task }) => task),
      plan.jobs.map(({ task }) => task),
    );
    assert.deepEqual(
      camps.map(({ size, radius, nests }) => [size, radius, nests.length]),
      plan.camps.map(({ size, nests }) => [size, campRadius[size], nests.length]),
    );
    assert.equal(caches.length, plan.caches.length);
  }
});

test('camps keep their distance from one another and the jobs, and a harder mission holds more of them', () => {
  for (const { at, plan } of made) {
    const [target, ...others] = plan.camps,
      camps = plan.camps.filter(({ size }) => size !== 'post');
    assert.ok(target!.nests.length >= 1, at);
    for (const [i, camp] of camps.entries()) {
      assert.equal(camp.nests.length, sizes.indexOf(camp.size), at);
      for (const other of camps.slice(i + 1)) assert.ok(distance(camp, other) > 150, `${at}: two camps as one`);
      for (const job of plan.jobs) if (job.task !== 'nest') assert.ok(distance(camp, job) > 95, `${at}: on a job`);
      assert.ok(distance(camp, plan.exit) > 115, `${at}: on the way out`);
      assert.ok(distance(camp, plan.centre) < edge, at);
    }
    assert.ok(
      others.some(({ size }) => size === 'post'),
      `${at}: no guard posts`,
    );
  }
  const nests = ({ camps }: SortiePlan) => camps.reduce((sum, camp) => sum + camp.nests.length, 0);
  assert.ok(nests(made[3]!.plan) > nests(made[0]!.plan));
});

test('a landing is where it was asked for, or as near as can be and says why', () => {
  for (const { at, plan } of made) {
    const first = firstDrop(plan);
    assert.equal(first.why, undefined, at);
    assert.ok(first.near > 60, `${at}: the map starts beside the enemy`);
    let [stayed, moved] = [0, 0];
    for (let x = -360; x <= 360; x += 90)
      for (let z = -360; z <= 360; z += 90) {
        const asked = { x: plan.centre.x + x, z: plan.centre.z + z },
          drop = dropAt(plan, asked);
        // Its ground is known every two metres.
        assert.ok(drop.why ? drop.moved > 0 : drop.moved < 1.5, `${at}: ${drop.why} but moved ${drop.moved}`);
        if (drop.why) moved++;
        else stayed++;
        assert.equal(dropAt(plan, drop).why, undefined, `${at}: moved to where nobody can land`);
        assert.ok(distance(drop, plan.camps[drop.camp]!) === drop.near);
      }
    assert.ok(stayed && moved, `${at}: ${stayed} stayed, ${moved} moved`);
    assert.equal(dropAt(plan, { x: plan.centre.x + 2 * edge, z: plan.centre.z }).why, 'Past the edge');
  }
});

test('there is a way on foot from the landing to every job, never through what stands', () => {
  for (const { at, plan } of made) {
    const ways = new Ways(plan.ground),
      from = firstDrop(plan);
    for (const to of [...plan.jobs, plan.exit]) {
      const way = ways.between(from, to);
      assert.deepEqual(way.at(-1), [to.x, to.z]);
      assert.ok(length(from, way) >= distance(from, to) - 0.01, at);
      assert.ok(length(from, way) < 2400, `${at}: ${length(from, way)} m`);
      let last: { x: number; z: number } = from;
      for (const [x, z] of way.slice(0, -1)) {
        const parts = Math.ceil(Math.hypot(x - last.x, z - last.z));
        for (let n = 0.5; n < parts; n++) {
          const near = plan.ground.near({
            x: last.x + ((x - last.x) * n) / parts,
            z: last.z + ((z - last.z) * n) / parts,
          });
          assert.equal(plan.ground.room[near], 2, `${at}: through a wall`);
        }
        last = { x, z };
      }
    }
  }
});

test('the same place, seed and difficulty make the same mission to the byte, and another day another', () => {
  const { province, seed, shape } = landing(PLACES[0][0])!,
    region = generateRegion(province, seed, shape);
  const bytes = (own: number) => {
    const plan = planSortie(region, own, 0);
    return sortieGround(plan, own, firstDrop(plan)).orders;
  };
  assert.deepEqual(bytes(seed), sortieGround(made[0]!.plan, seed, firstDrop(made[0]!.plan)).orders);
  assert.notDeepEqual(bytes(seed), bytes(seed + 1));
  assert.equal(difficulties.length, 5);
});

test('the map shows ground nobody can stand on by its pattern, not only by a darker color', () => {
  const { ground } = made[0]!.plan,
    { side, pixels } = chartPixels(ground, ground.within),
    bright = (u: number, v: number) => pixels[(v * side + u) * 4 + 2]!;
  assert.equal(side, (ground.side - 1) * 2 + 1);
  assert.equal(pixels[3], 0, 'the map goes on past the mission');
  let [hatched, all] = [0, 0];
  for (let j = 4; j < ground.side - 8; j += 5)
    for (let i = 4; i < ground.side - 8; i += 5) {
      const block = Array.from({ length: 64 }, (_, n) => ground.shut[(j + (n >> 3)) * ground.side + i + (n & 7)]);
      const inside = [0, 63].every((n) => pixels[((j * 2 + (n >> 3) * 2) * side + i * 2 + (n & 7) * 2) * 4 + 3]);
      if (!inside || !block.every((kind) => kind === 1)) continue;
      all++;
      const row = Array.from({ length: 14 }, (_, n) => bright(i * 2 + n, j * 2 + 7));
      hatched += Number(Math.max(...row) > Math.min(...row) * 1.5);
    }
  assert.ok(all > 10 && hatched / all > 0.95, `${hatched} of ${all}`);
});
