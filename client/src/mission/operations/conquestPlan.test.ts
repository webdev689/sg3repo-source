import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findsAt } from '../../../../shared/missionPay.ts';
import type { Sides } from '../../../../shared/war/cause.ts';
import { missionFrom } from '../../rules/mission.ts';
import { conquestGround } from './conquestGround.ts';
import { fromLine, landsBy, planConquest, postRadius, type ConquestPlan } from './conquestPlan.ts';
import { distance, type XZ } from './land.ts';
import { landing } from './landings.ts';
import { survey } from './missionAt.ts';
import { generateRegion } from './regions.ts';
import { edge } from './sortiePlan.ts';
import { length, Ways } from './ways.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const FILE = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Crimson' };
/** A region of the galaxy map in each of four unlike landforms, each between other sides at another difficulty. */
const PLACES: readonly (readonly [at: string, level: number, sides: Sides])[] = [
  ['juniper/sower-fen', 0, { ours: 'Crimson', theirs: 'Dorset', attacks: true, garrison: null }],
  ['rusk/cinder-cone', 1, { ours: 'Jovian', theirs: 'Saturnian', attacks: false, garrison: 'ours' }],
  ['nacre/breakwater', 3, { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: 'theirs' }],
  ['thorn/needle-field', 4, { ours: 'Saturnian', theirs: 'Jovian', attacks: false, garrison: null }],
];
const planned = ([at, level, sides]: (typeof PLACES)[number]) => {
  const { province, seed, shape } = landing(at)!;
  return planConquest(generateRegion(province, seed, shape), seed, level, sides);
};
const made = PLACES.map((place) => ({ at: place[0], place, plan: planned(place) }));

/** What the rules hold of a fight's first tick, for a squad that asked to land at a point. */
function landed(plan: ConquestPlan, asked: XZ | null) {
  const ground = conquestGround(plan, 5, asked),
    mission = missionFrom(MODULE);
  mission.make(FILE, { assist: false, story: false, steady: false }, 5);
  mission.deploy(ground.land, ground.orders);
  mission.tick();
  return { ground, run: mission.state()! };
}

test('the rules take the fight of each kind of land, between the sides and over the posts the plan names', () => {
  for (const { at, plan } of made) {
    const { ground, run } = landed(plan, null),
      { ours, theirs, attacks, level, posts, armies } = run.conquest!;
    assert.deepEqual([ours, theirs, attacks], [plan.sides.ours, plan.sides.theirs, plan.sides.attacks], at);
    assert.equal(level, plan.level);
    assert.deepEqual(
      posts.map(({ holder }) => holder),
      plan.posts.map(({ holder }) => holder),
      at,
    );
    for (const [n, post] of posts.entries()) assert.ok(distance(post, plan.posts[n]!) < 0.1, `${at}: post moved`);
    assert.ok(distance(run.p, ground.drop) < 0.1, `${at}: moved`);
    assert.ok(Math.abs(run.p.motion!.height - plan.region.height(run.p.x, run.p.z)) < 0.1, `${at}: off the ground`);
    assert.ok(armies.every(({ strength, full }) => full > 0 && full - strength < 0.1));
  }
});

test('the side that holds the planet has more to spend there', () => {
  const [, ours, theirs] = made.map(({ plan }) => landed(plan, null).run.conquest!.armies.map(({ full }) => full));
  const without = made.map(({ plan }) =>
    landed({ ...plan, sides: { ...plan.sides, garrison: null } }, null).run.conquest!.armies.map(({ full }) => full),
  );
  assert.deepEqual([ours![0]! - without[1]![0]!, ours![1]! - without[1]![1]!], [20, 0]);
  assert.deepEqual([theirs![0]! - without[2]![0]!, theirs![1]! - without[2]![1]!], [0, 20]);
});

test('five posts stand apart on the field, each with a way to the next, and the way out is off by itself', () => {
  for (const { at, plan } of made) {
    const { posts, exit, centre, ground, landings } = plan,
      ways = new Ways(ground);
    assert.equal(posts.length, 5);
    for (const [n, post] of posts.entries()) {
      assert.ok(distance(post, centre) < edge, at);
      assert.ok(distance(post, exit) > 60, `${at}: the way out is at a post`);
      for (const other of posts.slice(n + 1)) assert.ok(distance(post, other) >= 95, `${at}: two posts as one`);
      assert.ok(distance(landings[n]!, post) < postRadius + 17, `${at}: lands far from the post`);
      const next = posts[n + 1] ?? exit,
        way = length(post, ways.between(post, next));
      assert.ok(way > 0 && way < distance(post, next) * 3, `${at}: no way on from post ${n}`);
    }
  }
});

test('every post has something to fight from, and none of it stands in the way of the vehicles or a landing', () => {
  let lanes = 0;
  for (const { at, plan } of made) {
    const cover = plan.parts.filter(({ id }) => id.startsWith('cover'));
    for (const post of plan.posts)
      assert.ok(cover.filter((part) => distance(part, post) < postRadius + 4).length >= 3, `${at}: a bare post`);
    for (const part of cover) {
      assert.ok(distance(part, plan.exit) > 6, `${at}: on the way out`);
      for (const spot of plan.landings) assert.ok(distance(part, spot) > 2.4, `${at}: where the squad lands`);
      if (plan.lane.length) assert.ok(fromLine(plan.lane, part) > 4.4, `${at}: in the lane`);
    }
    if (!plan.lane.length) continue;
    lanes++;
    assert.ok(plan.posts.filter((post) => fromLine(plan.lane, post) < 30).length >= 3, `${at}: a lane to nowhere`);
  }
  assert.ok(lanes >= 2, 'vehicles have nowhere to go');
});

test('the whole vehicle lane clears the ground and flags, including between transmitted points', () => {
  // The winding route at Clear Vein comes close to the packet limit and has long stretches between points.
  const at = 'suture/clear-vein',
    sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const,
    field = survey({ at, kind: 'conquest', level: 4, day: 20_000, won: 1, cause: { front: 0, sides } });
  assert.ok(field.kind === 'conquest' && field.plan.lane.length);
  for (const { plan, at: site } of [...made, { plan: field.plan, at }]) {
    const { ground, lane, posts, exit } = plan;
    if (!lane.length) continue;
    assert.ok(lane.length <= 400, site);
    for (const flag of [...posts, exit]) assert.ok(fromLine(lane, flag) > 7, site);
    for (let n = 1; n < lane.length; n++) {
      const a = lane[n - 1]!,
        b = lane[n]!,
        steps = Math.ceil(distance(a, b) / 0.1);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps,
          id = ground.near({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
        let [low, high] = [Infinity, -Infinity];
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            const sample = ground.step(id, i, j);
            assert.ok(ground.room[sample] === 2 && ground.clear(id, i, j), site);
            low = Math.min(low, ground.heights[sample]!);
            high = Math.max(high, ground.heights[sample]!);
          }
        assert.ok(high - low < 2.6, site);
      }
    }
  }
});

test('landed outposts fit the mission protocol and leave the road, flags, landings and extraction clear', () => {
  for (const { at, plan } of made) {
    const { outposts, parts, posts, lane, landings, exit } = plan;
    assert.ok(parts.length <= 4096 && lane.length <= 400, at);
    assert.ok(new Set(parts.flatMap((p) => (p.built ? [p.built.of] : []))).size <= 1024, at);
    assert.ok(
      outposts.some((site) => site.kind === 'bunker'),
      at,
    );
    assert.ok(
      outposts.some((site) => site.kind === 'freight'),
      at,
    );
    assert.ok(
      outposts.some((site) => site.kind === 'relay'),
      at,
    );
    for (const site of outposts) {
      assert.ok(
        site.parts.every((p) => parts.includes(p)),
        at,
      );
      assert.ok(fromLine(lane, site) > 5 + site.radius, at);
      assert.ok(
        landings.every((p) => distance(p, site) > 5 + site.radius),
        at,
      );
      assert.ok(
        posts.every((p) => distance(p, site) > 3.2 + site.radius),
        at,
      );
      assert.ok(distance(site, exit) > 9 + site.radius, at);
    }
  }
});

test('what a mission pays lies about the field, on ground a soldier can walk to and off the vehicles’ lane', () => {
  for (const { at, plan } of made) {
    const { finds, ground, posts, landings, exit, level, lane } = plan,
      told = landed(plan, null).run.conquest!.finds;
    // The rules leave Shards on one mission in four, at one of the places there are for them: this is such a one.
    const laid = finds.filter((find) => find.kind !== 'shards' || told.some((one) => distance(one, find) < 0.01));
    assert.equal(laid.filter(({ kind }) => kind === 'shards').length, 1, at);
    assert.equal(told.length, laid.length, at);
    for (const [i, find] of laid.entries()) {
      assert.deepEqual([told[i]!.kind, told[i]!.count, told[i]!.taken], [find.kind, find.count, null], at);
      assert.ok(distance(told[i]!, find) < 0.01, `${at}: moved`);
    }
    for (const [i, find] of finds.entries()) {
      assert.equal(ground.room[ground.near(find)], 2, `${at}: nobody can stand there`);
      for (const other of finds.slice(i + 1)) assert.ok(distance(other, find) > 5, `${at}: two as one`);
      for (const other of [...posts, ...landings, exit]) assert.ok(distance(other, find) > 5, `${at}: in the way`);
      if (lane.length) assert.ok(fromLine(lane, find) > 3.4, `${at}: in the lane`);
    }
    const lie = (kind: 'shards' | 'alloy' | 'weapon') => finds.filter((find) => find.kind === kind),
      [shards, cases] = [lie('shards'), lie('weapon')];
    assert.deepEqual({ alloy: lie('alloy').length, shards: shards.length, weapon: cases.length }, findsAt(level), at);
    for (const find of shards) for (const post of posts) assert.ok(distance(find, post) > 40, `${at}: at a post`);
    assert.equal(posts[4]!.holder, 'theirs', at);
    assert.ok(distance(cases[0]!, posts[4]!) < 26, `${at}: a case nobody has to fight for`);
  }
});

test('the squad lands by the post it asked for among those its side holds, or by the furthest forward', () => {
  const { plan } = made[1]!,
    [first, second, third] = plan.posts;
  assert.deepEqual(
    plan.posts.map(({ holder }) => holder),
    ['ours', 'ours', null, null, 'theirs'],
  );
  assert.equal(landsBy(plan, null).post, 1);
  assert.equal(landsBy(plan, first!).post, 0);
  assert.equal(landsBy(plan, second!).post, 1);
  assert.ok(landsBy(plan, third!).post < 2, 'not by one nobody has');
  assert.ok(distance(landed(plan, first!).run.p, plan.landings[0]!) < 0.1);
});

test('the same region, seed and sides make the same fight to the byte', () => {
  const { place, plan } = made[0]!,
    bytes = ({ land, orders }: ReturnType<typeof conquestGround>) => [Buffer.from(land), Buffer.from(orders)];
  assert.deepEqual(bytes(conquestGround(planned(place), 5, null)), bytes(conquestGround(plan, 5, null)));
});
